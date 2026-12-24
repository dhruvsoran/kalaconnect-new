import { NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { ObjectId } from 'mongodb';
import { getDb } from '@/lib/mongodb';
import { getRequester, getClientIp } from '@/lib/auth-server';
import { sanitizeInput, sanitizeMultiline, validateEmail } from '@/lib/validation';
import { checkRateLimit } from '@/lib/rate-limit';
import { isDataUri, lineItemsWithImageUrls, productImageUrl, withImageUrls } from '@/lib/product-images';
import { buildProductFields } from '@/lib/product-validation';
import { artisanView, mergeLines, releaseStock, reserveStock } from '@/lib/orders-server';

const ALLOWED_COLLECTIONS = ['users', 'orders', 'products', 'carts', 'likes', 'comments', 'contactMessages', 'systemLogs'];
const LOG_LEVELS = ['info', 'warn', 'error', 'success', 'debug'];

function str(value: unknown, max = 1000): string {
  return typeof value === 'string' ? sanitizeInput(value, max) : '';
}

function toObjectId(id: unknown): ObjectId | null {
  if (typeof id !== 'string' || !ObjectId.isValid(id)) return null;
  try {
    return new ObjectId(id);
  } catch {
    return null;
  }
}

function queryParams(url: URL): Record<string, string> {
  const safe: Record<string, string> = {};
  for (const [key, value] of url.searchParams.entries()) {
    if (key.includes('$')) continue;
    safe[key] = sanitizeInput(value, 200);
  }
  return safe;
}

// Reject oversized JSON payloads early
function isPayloadTooLarge(req: Request, limit = 200 * 1024): boolean {
  const len = req.headers.get('content-length');
  return !!len && parseInt(len, 10) > limit;
}

async function logToDB(level: string, category: string, message: string, details?: string, extra?: Record<string, any>) {
  try {
    const db = await getDb();
    await db.collection('systemLogs').insertOne({
      level, category, message, details: details || '', ...extra, createdAt: new Date(),
    });
  } catch { /* logging is best-effort */ }
}

function mapItems(items: any[]) {
  return items.map((it: any) => ({ id: it._id?.toString?.(), ...it, _id: undefined }));
}

function mapProducts(items: any[]) {
  return mapItems(items).map((p) => withImageUrls(p, p.id));
}

function mapOrders(items: any[]) {
  return mapItems(items).map((o) => ({ ...o, items: lineItemsWithImageUrls(o.items) }));
}

function idOf(user: any): string {
  return user?._id?.toString?.() || '';
}

// --- GET handlers ---

async function handleGetUsers(col: any, requester: any) {
  if (!requester || requester.role !== 'admin') return NextResponse.json({ data: [] });
  const items = await col.find({}, { projection: { password: 0, tokenVersion: 0 } }).toArray();
  const data = items.map((it: any) => ({
    id: it._id?.toString?.(),
    email: it.email, name: it.name || null, role: it.role || 'buyer', avatar: it.avatar || null,
  }));
  return NextResponse.json({ data });
}

async function handleGetOrders(col: any, requester: any) {
  if (!requester) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  let query: any;
  if (requester.role === 'admin') query = {};
  else if (requester.role === 'artisan') query = { 'items.artisanId': idOf(requester) };
  else query = { buyerId: idOf(requester) };
  const items = await col.find(query).sort({ createdAt: -1 }).limit(500).toArray();
  let data = mapOrders(items);
  // Artisans only see their own line items and their share of the total
  if (requester.role === 'artisan') data = data.map((o) => artisanView(o, idOf(requester)));
  return NextResponse.json({ data });
}

async function handleGetCarts(col: any, requester: any) {
  if (!requester) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const cart = await col.findOne({ userId: idOf(requester) });
  if (!cart) return NextResponse.json({ data: { items: [] } });
  const items = await refreshCartItems(lineItemsWithImageUrls(cart.items));
  return NextResponse.json({
    data: { id: cart._id?.toString?.(), ...cart, _id: undefined, items },
  });
}

/**
 * Cart lines are snapshots. Re-read the live product so the buyer always sees
 * the current name/price, and flag lines that can no longer be bought.
 */
async function refreshCartItems(items: any[]): Promise<any[]> {
  const ids = items.map((i) => toObjectId(i?.id || i?.productId)).filter(Boolean) as ObjectId[];
  if (ids.length === 0) return items.map((i) => ({ ...i, available: false, unavailableReason: 'No longer available' }));
  const db = await getDb();
  const products = await db
    .collection('products')
    .find({ _id: { $in: ids } }, { projection: { name: 1, price: 1, status: 1, stock: 1, image: 1, artisanName: 1, updatedAt: 1, createdAt: 1 } })
    .toArray();
  const byId = new Map(products.map((p) => [p._id.toString(), p]));
  return items.map((item) => {
    const id = String(item?.id || item?.productId || '');
    const p = byId.get(id);
    if (!p || p.status !== 'Active') return { ...item, available: false, unavailableReason: 'No longer available' };
    if (typeof p.stock === 'number' && p.stock <= 0) return { ...item, available: false, unavailableReason: 'Sold out' };
    return {
      ...item,
      name: p.name ?? item.name,
      price: typeof p.price === 'number' ? p.price : item.price,
      image: isDataUri(p.image) ? productImageUrl(id) : (p.image || item.image || ''),
      available: true,
    };
  });
}

async function handleGetProducts(col: any, requester: any, url: URL) {
  const params = queryParams(url);
  const limit = Math.min(Math.max(parseInt(params.limit || '200', 10) || 200, 1), 200);
  const skip = Math.min(Math.max(parseInt(params.skip || '0', 10) || 0, 0), 10_000);

  let query: any = { status: 'Active' };
  if (requester?.role === 'admin') query = {};
  else if (requester?.role === 'artisan') query = { $or: [{ artisanId: idOf(requester) }, { status: 'Active' }] };

  let cursor = col.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit);
  if (params.select) {
    const fields = params.select.split(',').map((f) => f.trim()).filter((f) => /^[a-zA-Z0-9_]+$/.test(f) && f !== 'id');
    if (fields.length > 0) {
      const projection: Record<string, 1> = { updatedAt: 1, createdAt: 1 };
      fields.forEach((f) => { projection[f] = 1; });
      cursor = cursor.project(projection);
    }
  }
  const items = await cursor.toArray();
  return NextResponse.json({ data: mapProducts(items) });
}

async function handleGetComments(col: any, url: URL) {
  const params = queryParams(url);
  if (!params.productId) return NextResponse.json({ data: [] });
  const items = await col.find({ productId: params.productId }).sort({ createdAt: -1 }).limit(200).toArray();
  const data = items.map((it: any) => ({
    id: it._id?.toString?.(),
    productId: it.productId, userId: it.userId,
    userName: it.userName || 'User', text: it.text, createdAt: it.createdAt,
  }));
  return NextResponse.json({ data });
}

async function handleGetLikes(col: any, requester: any, url: URL) {
  const params = queryParams(url);
  if (!params.productId) return NextResponse.json({ data: [] });
  const count = await col.countDocuments({ productId: params.productId });
  let isLiked = false;
  if (requester) {
    isLiked = !!(await col.findOne({ productId: params.productId, userId: idOf(requester) }));
  }
  return NextResponse.json({ data: { count, isLiked } });
}

async function handleGetLogs(col: any, requester: any, url: URL) {
  if (!requester || requester.role !== 'admin') return NextResponse.json({ data: [] });
  const params = queryParams(url);
  const limit = Math.min(Math.max(parseInt(params.limit || '100', 10) || 100, 1), 500);
  const query: any = {};
  if (params.level) query.level = params.level;
  if (params.category) query.category = params.category;
  const items = await col.find(query).sort({ createdAt: -1 }).limit(limit).toArray();
  return NextResponse.json({ data: mapItems(items) });
}

// --- POST handlers ---

function newOrderId(): string {
  return `#KC${randomBytes(4).toString('hex').toUpperCase()}`;
}

function newTrackingNumber(): string {
  return `AWB${parseInt(randomBytes(4).toString('hex'), 16).toString().padStart(10, '0').slice(0, 10)}`;
}

async function handlePostOrders(col: any, requester: any, body: any) {
  if (!requester) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if ((requester.role || 'buyer') !== 'buyer') {
    return NextResponse.json({ error: 'Switch to your buyer account to place orders.' }, { status: 403 });
  }
  const rawItems = Array.isArray(body?.items) ? body.items : [];
  if (rawItems.length === 0) return NextResponse.json({ error: 'Order has no items' }, { status: 400 });
  if (rawItems.length > 50) return NextResponse.json({ error: 'Order exceeds maximum of 50 items' }, { status: 400 });

  // Every line is rebuilt from the products collection — client-supplied
  // names, prices and artisan ids are never trusted.
  const db = await getDb();
  const products = db.collection('products');
  const items: any[] = [];
  for (const raw of rawItems) {
    const oid = toObjectId(raw?.productId);
    if (!oid) return NextResponse.json({ error: 'Some items in your cart are no longer available. Please remove them and try again.' }, { status: 400 });
    const product = await products.findOne({ _id: oid, status: 'Active' });
    if (!product || typeof product.price !== 'number' || product.price < 0) {
      return NextResponse.json({ error: 'A product in your cart is no longer available' }, { status: 400 });
    }
    if (product.artisanId && product.artisanId === idOf(requester)) {
      return NextResponse.json({ error: `You can't buy your own product (${product.name}).` }, { status: 400 });
    }
    const quantity = Number.isInteger(raw?.quantity) ? Math.max(1, Math.min(99, raw.quantity)) : 1;
    const productId = oid.toString();
    items.push({
      productId,
      productName: product.name,
      image: isDataUri(product.image) ? productImageUrl(productId) : (product.image || ''),
      artisanId: product.artisanId || '',
      artisanName: product.artisanName || 'Unknown Artisan',
      price: product.price,
      quantity,
    });
  }
  const subtotal = items.reduce((sum, it) => sum + it.price * it.quantity, 0);

  const s = body?.shipping || {};
  const shipping = {
    name: str(s.name, 100),
    address: str(s.address, 300),
    city: str(s.city, 100),
    pincode: str(s.pincode, 10),
  };
  if (!shipping.name || !shipping.address || !shipping.city || !/^\d{6}$/.test(shipping.pincode)) {
    return NextResponse.json({ error: 'Please provide a complete shipping address' }, { status: 400 });
  }

  // Optional gift: a note printed on the Kala Passport card in the parcel
  let gift: { isGift: true; recipientName: string; message: string; hidePrices: boolean } | null = null;
  if (body?.gift && body.gift.isGift === true) {
    gift = {
      isGift: true,
      recipientName: str(body.gift.recipientName, 80),
      message: typeof body.gift.message === 'string' ? sanitizeMultiline(body.gift.message, 300) : '',
      hidePrices: body.gift.hidePrices !== false,
    };
  }

  // Take stock atomically; handmade pieces are often one-of-a-kind
  const lines = mergeLines(items.map((it) => ({ productId: it.productId, quantity: it.quantity })));
  const reserved = await reserveStock(lines);
  if (!reserved.ok) {
    const name = items.find((it) => it.productId === reserved.productId)?.productName || 'An item';
    const msg = reserved.available > 0
      ? `Only ${reserved.available} of "${name}" left. Please reduce the quantity.`
      : `"${name}" just sold out. Please remove it from your cart.`;
    return NextResponse.json({ error: msg }, { status: 409 });
  }

  const now = new Date();
  const orderId = newOrderId();
  const doc = {
    orderId,
    date: now.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
    trackingNumber: newTrackingNumber(),
    items,
    subtotal,
    total: subtotal,
    shipping,
    paymentMethod: 'cod',
    gift,
    buyerId: idOf(requester),
    buyerName: requester.name || shipping.name || 'Unknown',
    buyerEmail: requester.email || '',
    status: 'Processing',
    stockReserved: true,
    statusHistory: [{ status: 'Processing', timestamp: now, updatedBy: 'system', updatedByRole: 'system', note: 'Order placed' }],
    createdAt: now,
    updatedAt: now,
  };
  let res;
  try {
    res = await col.insertOne(doc);
  } catch (e) {
    await releaseStock(lines); // don't lose stock if the write fails
    throw e;
  }
  const id = res.insertedId?.toString?.() || null;
  logToDB('success', 'order', `New order placed: ${orderId}`,
    `Buyer: ${requester.name || requester.email}, Total: ₹${subtotal}`,
    { userId: idOf(requester), userEmail: requester.email, userRole: requester.role });
  return NextResponse.json({ id, orderId });
}

async function handlePostProducts(col: any, requester: any, body: any) {
  if (!requester || (requester.role !== 'artisan' && requester.role !== 'admin')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  const built = buildProductFields(body, { partial: false });
  if (!built.ok) return NextResponse.json({ error: built.error }, { status: 400 });
  const now = new Date();
  const res = await col.insertOne({
    ...built.fields,
    artisanId: idOf(requester),
    artisanName: requester.name || 'Unknown Artisan',
    createdAt: now,
    updatedAt: now,
  });
  const productId = res.insertedId?.toString?.() || null;
  logToDB('success', 'product', `New product created: ${built.fields.name}`,
    `Artisan: ${requester.name || requester.email}, Price: ₹${built.fields.price}`,
    { userId: idOf(requester), userEmail: requester.email, userRole: requester.role });
  return NextResponse.json({ id: productId });
}

async function handlePostLikes(col: any, requester: any, body: any) {
  if (!requester) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const oid = toObjectId(body?.productId);
  if (!oid) return NextResponse.json({ error: 'productId required' }, { status: 400 });
  const productId = oid.toString();
  const userId = idOf(requester);
  if (body?.action === 'remove') {
    await col.deleteOne({ productId, userId });
    return NextResponse.json({ ok: true });
  }
  const res = await col.findOneAndUpdate(
    { productId, userId },
    { $setOnInsert: { productId, userId, createdAt: new Date() } },
    { upsert: true, returnDocument: 'after' },
  );
  return NextResponse.json({ id: res?._id?.toString?.() || null });
}

async function handlePostComments(col: any, requester: any, body: any) {
  if (!requester) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const oid = toObjectId(body?.productId);
  const text = typeof body?.text === 'string' ? sanitizeMultiline(body.text, 1000) : '';
  if (!oid || !text) return NextResponse.json({ error: 'productId and text are required' }, { status: 400 });
  const rl = await checkRateLimit(`comment:${idOf(requester)}`, 10, 600);
  if (!rl.success) return NextResponse.json({ error: 'You are commenting too fast. Please wait a bit.' }, { status: 429 });
  const db = await getDb();
  const exists = await db.collection('products').countDocuments({ _id: oid, status: 'Active' }, { limit: 1 });
  if (!exists) return NextResponse.json({ error: 'Product not found' }, { status: 404 });
  const res = await col.insertOne({
    productId: oid.toString(), userId: idOf(requester),
    userName: requester.name || 'User', text, createdAt: new Date(),
  });
  return NextResponse.json({ id: res.insertedId?.toString?.() || null });
}

async function cartItemFromProduct(productId: unknown) {
  const oid = toObjectId(productId);
  if (!oid) return null;
  const db = await getDb();
  const product = await db.collection('products').findOne({ _id: oid, status: 'Active' });
  if (!product) return null;
  const id = oid.toString();
  return {
    id,
    name: product.name,
    price: typeof product.price === 'number' ? product.price : 0,
    image: isDataUri(product.image) ? productImageUrl(id) : (product.image || ''),
    artisanId: product.artisanId || '',
    artisanName: product.artisanName || 'Unknown Artisan',
    description: typeof product.description === 'string' ? product.description.slice(0, 300) : '',
    category: product.category || '',
    soldOut: typeof product.stock === 'number' && product.stock <= 0,
  };
}

async function handlePostCarts(col: any, requester: any, body: any) {
  if (!requester) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const action = body?.action || null;
  const userId = idOf(requester);

  if (action === 'add' && body?.product) {
    // Cart lines are derived from the product record, not from the client
    if ((requester.role || 'buyer') !== 'buyer') {
      return NextResponse.json({ error: 'Switch to your buyer account to shop.' }, { status: 403 });
    }
    const item = await cartItemFromProduct(body.product.id || body.product._id || body.product.productId);
    if (!item) return NextResponse.json({ error: 'Product not available' }, { status: 400 });
    if (item.artisanId && item.artisanId === userId) {
      return NextResponse.json({ error: "You can't buy your own product." }, { status: 400 });
    }
    if (item.soldOut) return NextResponse.json({ error: 'This piece is sold out.' }, { status: 409 });
    delete (item as any).soldOut;
    const cart = await col.findOne({ userId }, { projection: { items: 1 } });
    const items: any[] = cart?.items || [];
    if (items.some((i: any) => i.id === item.id || i.name === item.name)) {
      return NextResponse.json({ ok: true });
    }
    if (items.length >= 50) return NextResponse.json({ error: 'Cart full' }, { status: 400 });
    await col.updateOne(
      { userId },
      { $push: { items: item } as any, $setOnInsert: { userId, createdAt: new Date() } },
      { upsert: true },
    );
    return NextResponse.json({ ok: true });
  }

  if (action === 'remove' && (body?.productName || body?.productId)) {
    const pull: any = body.productId ? { id: str(body.productId, 64) } : { name: str(body.productName, 150) };
    await col.updateOne({ userId }, { $pull: { items: pull } as any });
    return NextResponse.json({ ok: true });
  }

  if (action === 'clear') {
    await col.updateOne({ userId }, { $set: { items: [] } }, { upsert: true });
    return NextResponse.json({ ok: true });
  }

  if (Array.isArray(body?.items)) {
    if (body.items.length > 50) {
      return NextResponse.json({ error: 'Cart exceeds maximum of 50 items' }, { status: 400 });
    }
    const items: any[] = [];
    for (const raw of body.items) {
      const item = await cartItemFromProduct(raw?.productId || raw?.id);
      if (!item) continue;
      const quantity = Number.isInteger(raw?.quantity) ? Math.max(1, Math.min(99, raw.quantity)) : 1;
      const { soldOut: _soldOut, ...rest } = item;
      items.push({ ...rest, productId: item.id, productName: item.name, quantity });
    }
    await col.updateOne({ userId }, { $set: { items } }, { upsert: true });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Invalid cart action' }, { status: 400 });
}

async function handlePostContact(col: any, body: any, ip: string) {
  const name = str(body?.name, 100);
  const email = str(body?.email, 254).toLowerCase();
  const subject = str(body?.subject, 200);
  const message = typeof body?.message === 'string' ? sanitizeMultiline(body.message, 4000) : '';
  if (!name || !email || !subject || !message) {
    return NextResponse.json({ error: 'Name, email, subject, and message are required' }, { status: 400 });
  }
  if (!validateEmail(email)) return NextResponse.json({ error: 'Invalid email' }, { status: 400 });
  const rl = await checkRateLimit(`contact:${ip}`, 3, 600);
  if (!rl.success) {
    return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 });
  }
  const res = await col.insertOne({
    name, email, phone: str(body?.phone, 20), subject, message, read: false, createdAt: new Date(),
  });
  return NextResponse.json({ id: res.insertedId?.toString?.() || null });
}

async function handlePostLogs(col: any, requester: any, body: any) {
  if (!requester || requester.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  const res = await col.insertOne({
    level: LOG_LEVELS.includes(body?.level) ? body.level : 'info',
    category: str(body?.category, 50) || 'system',
    message: str(body?.message), details: str(body?.details),
    userId: idOf(requester), userEmail: requester.email || '',
    userRole: requester.role || '', ip: str(body?.ip, 64), path: str(body?.path, 300),
    method: str(body?.method, 10), statusCode: Number(body?.statusCode) || 0,
    duration: Number(body?.duration) || 0, createdAt: new Date(),
  });
  return NextResponse.json({ id: res.insertedId?.toString?.() || null });
}

// --- Route handlers ---

export async function GET(req: Request, { params }: { params: Promise<{ collection: string }> }) {
  const { collection } = await params;
  if (!ALLOWED_COLLECTIONS.includes(collection)) {
    return NextResponse.json({ error: 'Collection not accessible' }, { status: 403 });
  }
  const db = await getDb();
  const col = db.collection(collection);
  const requester = await getRequester(req);
  const url = new URL(req.url);

  switch (collection) {
    case 'users': return handleGetUsers(col, requester);
    case 'orders': return handleGetOrders(col, requester);
    case 'carts': return handleGetCarts(col, requester);
    case 'products': return handleGetProducts(col, requester, url);
    case 'comments': return handleGetComments(col, url);
    case 'likes': return handleGetLikes(col, requester, url);
    case 'systemLogs': return handleGetLogs(col, requester, url);
    default:
      // Anything without an explicit read path (e.g. contactMessages) stays private
      if (!requester || requester.role !== 'admin') {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      return NextResponse.json({ data: mapItems(await col.find({}).sort({ createdAt: -1 }).limit(1000).toArray()) });
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ collection: string }> }) {
  const { collection } = await params;
  if (!ALLOWED_COLLECTIONS.includes(collection)) {
    return NextResponse.json({ error: 'Collection not accessible' }, { status: 403 });
  }
  // Products may carry an image (≤1.5 MB decoded ≈ 2 MB base64)
  const limit = collection === 'products' ? 2.5 * 1024 * 1024 : 200 * 1024;
  if (isPayloadTooLarge(req, limit)) {
    return NextResponse.json({ error: 'Payload too large' }, { status: 413 });
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  const db = await getDb();
  const col = db.collection(collection);

  if (collection === 'contactMessages') {
    return handlePostContact(col, body, getClientIp(req));
  }

  const requester = await getRequester(req);
  switch (collection) {
    case 'orders': return handlePostOrders(col, requester, body);
    case 'products': return handlePostProducts(col, requester, body);
    case 'likes': return handlePostLikes(col, requester, body);
    case 'comments': return handlePostComments(col, requester, body);
    case 'carts': return handlePostCarts(col, requester, body);
    case 'systemLogs': return handlePostLogs(col, requester, body);
    default: return NextResponse.json({ error: 'Collection not accessible' }, { status: 403 });
  }
}
