// Server-only: custom-piece commissions between a buyer and an artisan.
// Every rule is enforced here, never in the browser: who may act, which status
// changes are allowed (commission-rules.ts), price/size limits, and optimistic
// locking so two clicks can't both succeed.
import { randomBytes } from 'crypto';
import { ObjectId } from 'mongodb';
import { getDb } from '@/lib/mongodb';
import { checkRateLimit } from '@/lib/rate-limit';
import { sanitizeInput, sanitizeMultiline } from '@/lib/validation';
import { cleanCraft } from '@/lib/craft';
import { saveMedia } from '@/lib/media';
import { issuePassportsForOrder } from '@/lib/passport';
import { sendNotification } from '@/lib/notify';
import { isDataUri, productImageUrl } from '@/lib/product-images';
import {
  COMMISSION_LIMITS as L,
  OCCASIONS,
  commissionStatusForOrder,
  isCommissionAction,
  nextCommissionStatus,
  parseNeededBy,
  statusLabel,
  type CommissionActor,
  type CommissionStatus,
} from '@/lib/commission-rules';

type Result<T = any> = { ok: true; data: T } | { ok: false; error: string; code: number };
const fail = (error: string, code = 400): Result<never> => ({ ok: false, error, code });

const idOf = (u: any) => u?._id?.toString?.() || '';

function newCommissionCode() {
  return `CM-${randomBytes(4).toString('hex').toUpperCase()}`;
}

function intIn(value: unknown, min: number, max: number): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(n)) return null;
  const r = Math.round(n);
  return r >= min && r <= max ? r : null;
}

function actorFor(c: any, user: any): CommissionActor | null {
  const uid = idOf(user);
  if (uid && c.artisanId === uid) return 'artisan';
  if (uid && c.buyerId === uid) return 'buyer';
  if (user?.role === 'admin') return 'admin';
  return null;
}

/** What a participant may see. Never includes emails or internal bookkeeping. */
export function commissionView(c: any, viewer: CommissionActor) {
  return {
    id: c._id.toString(),
    code: c.code,
    viewer,
    status: c.status as CommissionStatus,
    statusLabel: statusLabel(c.status),
    title: c.title,
    brief: c.brief,
    size: c.size || '',
    occasion: c.occasion || '',
    budget: c.budget ?? null,
    neededBy: c.neededBy || null,
    productId: c.productId || '',
    productName: c.productName || '',
    productImage: c.productImage || '',
    buyerName: c.buyerName,
    artisanName: c.artisanName,
    referencePhotos: Array.isArray(c.referencePhotos) ? c.referencePhotos : [],
    quote: c.quote || null,
    quoteVersion: c.quoteVersion || 0,
    orderId: c.orderId || '',
    orderRef: c.orderRef || '',
    updates: (c.updates || []).map((u: any) => ({ by: u.by, name: u.name, text: u.text, photo: u.photo || '', kind: u.kind || 'message', at: u.at })),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

async function userEmail(userId: string): Promise<string | null> {
  if (!ObjectId.isValid(userId)) return null;
  const db = await getDb();
  const u = await db.collection('users').findOne({ _id: new ObjectId(userId) }, { projection: { email: 1 } });
  return u?.email || null;
}

// --- Create ----------------------------------------------------------------

export async function createCommission(user: any, body: any): Promise<Result> {
  if (!user) return fail('Please log in to request a custom piece.', 401);
  if ((user.role || 'buyer') !== 'buyer') return fail('Switch to your buyer account to request a custom piece.', 403);
  const uid = idOf(user);

  if (typeof body?.productId !== 'string' || !ObjectId.isValid(body.productId)) return fail('Choose an artwork to base your request on.');
  const db = await getDb();
  const product = await db.collection('products').findOne(
    { _id: new ObjectId(body.productId), status: 'Active' },
    { projection: { name: 1, artisanId: 1, artisanName: 1, image: 1, craft: 1 } }
  );
  if (!product || !product.artisanId) return fail('That artwork is no longer available.', 404);
  if (product.artisanId === uid) return fail("You can't commission yourself.");

  const title = sanitizeInput(String(body?.title ?? ''), L.titleMax);
  const brief = sanitizeMultiline(String(body?.brief ?? ''), L.briefMax);
  const size = sanitizeInput(String(body?.size ?? ''), L.sizeMax);
  const occasion = (OCCASIONS as readonly string[]).includes(body?.occasion) ? body.occasion : '';
  if (title.length < 3) return fail('Give your request a short title.');
  if (brief.length < L.briefMin) return fail(`Describe what you want in at least ${L.briefMin} characters.`);
  let budget: number | null = null;
  if (body?.budget !== undefined && body?.budget !== null && body?.budget !== '') {
    budget = intIn(body.budget, L.minBudget, L.maxBudget);
    if (budget === null) return fail(`Budget must be between ₹${L.minBudget} and ₹${L.maxBudget.toLocaleString('en-IN')}.`);
  }
  const needed = parseNeededBy(body?.neededBy);
  if (!needed.ok) return fail(needed.error);
  const photos: unknown[] = Array.isArray(body?.referencePhotos) ? body.referencePhotos : [];
  if (photos.length > 2) return fail('Up to 2 reference photos.');

  const rl = await checkRateLimit(`commission:create:${uid}`, 5, 24 * 60 * 60);
  if (!rl.success) return fail('You have sent several requests today. Please try again tomorrow.', 429);
  const open = await db.collection('commissions').countDocuments({
    buyerId: uid, artisanId: product.artisanId, status: { $in: ['Requested', 'Quoted'] },
  });
  if (open >= L.maxOpenPerPair) return fail('You already have open requests with this artisan. Please wait for a reply.', 429);

  const _id = new ObjectId();
  const referencePhotos: string[] = [];
  for (const p of photos) {
    const saved = await saveMedia({ kind: 'commission', ownerId: uid, commissionId: _id.toString(), dataUri: String(p) });
    if (!saved.ok) return fail(saved.error);
    referencePhotos.push(saved.url);
  }

  const now = new Date();
  const productId = product._id.toString();
  const doc = {
    _id,
    code: newCommissionCode(),
    buyerId: uid,
    buyerName: String(user.name || 'Buyer').slice(0, 100),
    artisanId: String(product.artisanId),
    artisanName: String(product.artisanName || 'Artisan').slice(0, 100),
    productId,
    productName: String(product.name || '').slice(0, 150),
    productImage: isDataUri(product.image) ? productImageUrl(productId) : String(product.image || ''),
    craft: cleanCraft(product.craft || {}),
    title, brief, size, occasion, budget,
    neededBy: needed.date,
    referencePhotos,
    status: 'Requested' as CommissionStatus,
    quote: null,
    quoteVersion: 0,
    orderRef: '',
    orderId: '',
    updates: [{ by: 'system', name: 'कलाConnect', kind: 'status', text: 'Request sent to the artisan.', photo: '', at: now }],
    lastNotified: {},
    createdAt: now,
    updatedAt: now,
  };
  await db.collection('commissions').insertOne(doc);
  logCommission('info', `Commission requested: ${doc.code}`, `Buyer ${uid} → artisan ${doc.artisanId}`, uid);

  await sendNotification({
    to: await userEmail(doc.artisanId),
    subject: `New custom order request: ${title}`,
    title: 'You have a new custom order request',
    intro: `${doc.buyerName} would like a custom piece inspired by "${doc.productName}".`,
    rows: [['Request', title], ['Details', brief], ['Size', size], ['Occasion', occasion],
      ['Budget', budget ? `₹${budget.toLocaleString('en-IN')}` : ''], ['Needed by', needed.date ? needed.date.toDateString() : '']],
    cta: { label: 'Reply with a quote', path: '/dashboard/commissions' },
  });
  return { ok: true, data: commissionView(doc, 'buyer') };
}

// --- Read ------------------------------------------------------------------

export async function listCommissions(user: any): Promise<Result> {
  if (!user) return fail('Unauthorized', 401);
  const uid = idOf(user);
  const db = await getDb();
  let query: any;
  let viewer: CommissionActor;
  if (user.role === 'admin') { query = {}; viewer = 'admin'; }
  else if (user.role === 'artisan') { query = { artisanId: uid }; viewer = 'artisan'; }
  else { query = { buyerId: uid }; viewer = 'buyer'; }
  const items = await db.collection('commissions').find(query).sort({ updatedAt: -1 }).limit(200).toArray();
  return { ok: true, data: items.map((c) => commissionView(c, user.role === 'admin' ? 'admin' : actorFor(c, user) || viewer)) };
}

export async function getCommission(id: string, user: any): Promise<Result> {
  if (!user) return fail('Unauthorized', 401);
  if (!ObjectId.isValid(id)) return fail('Not found', 404);
  const db = await getDb();
  const c = await db.collection('commissions').findOne({ _id: new ObjectId(id) });
  const actor = c ? actorFor(c, user) : null;
  if (!c || !actor) return fail('Not found', 404); // same answer whether it exists or not
  return { ok: true, data: commissionView(c, actor) };
}

// --- Actions ---------------------------------------------------------------

export async function actOnCommission(id: string, user: any, body: any): Promise<Result> {
  if (!user) return fail('Unauthorized', 401);
  if (!ObjectId.isValid(id)) return fail('Not found', 404);
  const action = body?.action;
  if (!isCommissionAction(action)) return fail('Unknown action.');

  const uid = idOf(user);
  const rl = await checkRateLimit(`commission:act:${uid}`, 30, 600);
  if (!rl.success) return fail('Too many updates. Please wait a few minutes.', 429);

  const db = await getDb();
  const col = db.collection('commissions');
  const _id = new ObjectId(id);
  const c = await col.findOne({ _id });
  const actor = c ? actorFor(c, user) : null;
  if (!c || !actor) return fail('Not found', 404);

  const next = nextCommissionStatus(c.status, action, actor);
  if (!next) {
    return fail(action === 'message' ? 'This request is closed.' : `You can't do that while the request is "${statusLabel(c.status)}".`, 409);
  }

  const now = new Date();
  const name = actor === 'admin' ? 'कलाConnect team' : actor === 'artisan' ? c.artisanName : c.buyerName;
  const set: Record<string, any> = { status: next, updatedAt: now };
  const extraUpdates: any[] = [];
  let photoUrl = '';
  let text = typeof body?.text === 'string' ? sanitizeMultiline(body.text, L.messageMax) : '';

  if (body?.photo) {
    if (action !== 'message' && action !== 'ready') return fail('Photos can only be added to messages.');
    const saved = await saveMedia({ kind: 'commission', ownerId: uid, commissionId: id, dataUri: String(body.photo) });
    if (!saved.ok) return fail(saved.error);
    photoUrl = saved.url;
  }

  switch (action) {
    case 'quote': {
      const price = intIn(body?.price, L.minPrice, L.maxPrice);
      const days = intIn(body?.days, L.minDays, L.maxDays);
      if (price === null) return fail(`Price must be between ₹${L.minPrice} and ₹${L.maxPrice.toLocaleString('en-IN')}.`);
      if (days === null) return fail(`Time needed must be ${L.minDays}–${L.maxDays} days.`);
      const note = typeof body?.note === 'string' ? sanitizeMultiline(body.note, L.quoteNoteMax) : '';
      set.quote = { price, days, note, at: now };
      set.quoteVersion = (c.quoteVersion || 0) + 1;
      extraUpdates.push({ by: actor, name, kind: 'quote', text: `Quoted ₹${price.toLocaleString('en-IN')}, ready in about ${days} day${days === 1 ? '' : 's'}.${note ? `\n${note}` : ''}`, photo: '', at: now });
      break;
    }
    case 'decline':
      extraUpdates.push({ by: actor, name, kind: 'status', text: text ? `Declined: ${text}` : 'The artisan declined this request.', photo: '', at: now });
      text = '';
      break;
    case 'cancel':
      extraUpdates.push({ by: actor, name, kind: 'status', text: text ? `Cancelled: ${text}` : 'Request cancelled.', photo: '', at: now });
      text = '';
      break;
    case 'ready':
      extraUpdates.push({ by: actor, name, kind: 'status', text: text || 'Your piece is finished and will be shipped soon.', photo: photoUrl, at: now });
      text = ''; photoUrl = '';
      break;
    case 'message':
      if (!text && !photoUrl) return fail('Write a message or add a photo.');
      break;
    case 'accept':
      return acceptQuote(c, user, body);
  }
  if (text || photoUrl) extraUpdates.push({ by: actor, name, kind: 'message', text, photo: photoUrl, at: now });

  // Optimistic lock on status (and quote version for quotes), plus a cap on thread length
  const filter: any = { _id, status: c.status, [`updates.${L.maxUpdates - extraUpdates.length}`]: { $exists: false } };
  if (action === 'quote') filter.quoteVersion = c.quoteVersion || 0;
  const updated = await col.findOneAndUpdate(
    filter,
    { $set: set, $push: { updates: { $each: extraUpdates } } as any },
    { returnDocument: 'after' }
  );
  if (!updated) {
    const fresh = await col.findOne({ _id }, { projection: { updates: 1 } });
    if ((fresh?.updates?.length || 0) >= L.maxUpdates - extraUpdates.length) return fail('This conversation is full. Please contact support.', 409);
    return fail('This request was just updated. Please refresh.', 409);
  }

  await notifyForAction(updated, action, actor, text);
  return { ok: true, data: commissionView(updated, actor) };
}

async function acceptQuote(c: any, user: any, body: any): Promise<Result> {
  if (!c.quote || typeof c.quote.price !== 'number') return fail('There is no quote to accept yet.', 409);
  if (Number(body?.quoteVersion) !== (c.quoteVersion || 0)) {
    return fail('The artisan has changed the quote. Please review the new price.', 409);
  }
  const s = body?.shipping || {};
  const shipping = {
    name: sanitizeInput(String(s.name ?? ''), 100),
    address: sanitizeInput(String(s.address ?? ''), 300),
    city: sanitizeInput(String(s.city ?? ''), 100),
    pincode: sanitizeInput(String(s.pincode ?? ''), 10),
  };
  if (!shipping.name || !shipping.address || !shipping.city || !/^\d{6}$/.test(shipping.pincode)) {
    return fail('Please provide a complete shipping address.');
  }

  const db = await getDb();
  const col = db.collection('commissions');
  const now = new Date();
  // Lock first: only one accept can move Quoted → InProgress for this quote version
  const locked = await col.findOneAndUpdate(
    { _id: c._id, status: 'Quoted', quoteVersion: c.quoteVersion || 0 },
    { $set: { status: 'InProgress', updatedAt: now } },
    { returnDocument: 'after' }
  );
  if (!locked) return fail('This request was just updated. Please refresh.', 409);

  const orderId = `#KC${randomBytes(4).toString('hex').toUpperCase()}`;
  const price = c.quote.price;
  const order = {
    orderId,
    date: now.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
    trackingNumber: `AWB${parseInt(randomBytes(4).toString('hex'), 16).toString().padStart(10, '0').slice(0, 10)}`,
    items: [{
      productId: '',
      commissionId: c._id.toString(),
      productName: `Custom: ${c.title}`.slice(0, 150),
      image: c.productImage || '',
      artisanId: c.artisanId,
      artisanName: c.artisanName,
      price,
      quantity: 1,
    }],
    subtotal: price,
    total: price,
    shipping,
    paymentMethod: 'cod',
    buyerId: c.buyerId,
    buyerName: c.buyerName,
    buyerEmail: user.email || '',
    status: 'Confirmed',
    stockReserved: false,
    isCommission: true,
    statusHistory: [
      { status: 'Processing', timestamp: now, updatedBy: 'system', updatedByRole: 'system', note: `Custom order ${c.code}` },
      { status: 'Confirmed', timestamp: now, updatedBy: 'system', updatedByRole: 'system', note: 'Quote accepted by buyer' },
    ],
    createdAt: now,
    updatedAt: now,
  };
  let insertedId: ObjectId;
  try {
    const res = await db.collection('orders').insertOne(order);
    insertedId = res.insertedId;
  } catch (e) {
    await col.updateOne({ _id: c._id, status: 'InProgress' }, { $set: { status: 'Quoted', updatedAt: new Date() } });
    throw e;
  }

  const updated = await col.findOneAndUpdate(
    { _id: c._id },
    {
      $set: { orderRef: insertedId.toString(), orderId },
      $push: { updates: { by: 'buyer', name: c.buyerName, kind: 'status', text: `Quote accepted. Order ${orderId} created (Cash on Delivery, ₹${price.toLocaleString('en-IN')}).`, photo: '', at: now } } as any,
    },
    { returnDocument: 'after' }
  );
  try {
    await issuePassportsForOrder({ ...order, _id: insertedId });
  } catch (e) {
    console.error('[passport] issue failed for commission order', orderId, e);
  }
  logCommission('success', `Commission accepted: ${c.code}`, `Order ${orderId}, ₹${price}`, c.buyerId);
  await notifyForAction(updated || locked, 'accept', 'buyer', '');
  return { ok: true, data: commissionView(updated || locked, 'buyer') };
}

async function notifyForAction(c: any, action: string, actor: CommissionActor, text: string) {
  const toArtisan = actor !== 'artisan';
  const recipientId = toArtisan ? c.artisanId : c.buyerId;
  const key = toArtisan ? 'artisan' : 'buyer';
  // Chat messages: at most one email per 30 minutes per person, so threads can't flood an inbox
  if (action === 'message') {
    const last = c.lastNotified?.[key] ? new Date(c.lastNotified[key]).getTime() : 0;
    if (Date.now() - last < 30 * 60 * 1000) return;
  }
  const db = await getDb();
  await db.collection('commissions').updateOne({ _id: c._id }, { $set: { [`lastNotified.${key}`]: new Date() } });

  const copy: Record<string, { subject: string; title: string; intro: string }> = {
    quote: { subject: `Quote for "${c.title}"`, title: 'The artisan sent you a quote', intro: `${c.artisanName} quoted ₹${Number(c.quote?.price || 0).toLocaleString('en-IN')} (about ${c.quote?.days} days) for "${c.title}".` },
    decline: { subject: `Update on "${c.title}"`, title: 'Your request was declined', intro: `${c.artisanName} can't take on "${c.title}" right now. You can request a piece from another artisan.` },
    accept: { subject: `Quote accepted: "${c.title}"`, title: 'Your quote was accepted 🎉', intro: `${c.buyerName} accepted your quote. Order ${c.orderId} has been created — you can start making the piece.` },
    cancel: { subject: `Request cancelled: "${c.title}"`, title: 'A request was cancelled', intro: `The request "${c.title}" was cancelled.` },
    ready: { subject: `Your piece is ready: "${c.title}"`, title: 'Your custom piece is finished', intro: `${c.artisanName} has finished "${c.title}". It will be shipped soon.` },
    message: { subject: `New message about "${c.title}"`, title: 'You have a new message', intro: text.slice(0, 300) || 'A new photo was shared.' },
  };
  const m = copy[action];
  if (!m) return;
  await sendNotification({ to: await userEmail(recipientId), ...m, cta: { label: 'Open the request', path: '/dashboard/commissions' } });
}

/** Called after an order status change (orders-server.ts). */
export async function syncCommissionFromOrder(order: any, orderStatus: string) {
  const items: any[] = Array.isArray(order?.items) ? order.items : [];
  const ids = items.map((i) => i?.commissionId).filter((x) => typeof x === 'string' && ObjectId.isValid(x));
  if (ids.length === 0) return;
  const db = await getDb();
  const col = db.collection('commissions');
  for (const id of ids) {
    const c = await col.findOne({ _id: new ObjectId(id) }, { projection: { status: 1 } });
    const next = c ? commissionStatusForOrder(c.status, orderStatus) : null;
    if (!c || !next) continue;
    const now = new Date();
    await col.updateOne(
      { _id: c._id, status: c.status },
      {
        $set: { status: next, updatedAt: now },
        $push: { updates: { by: 'system', name: 'कलाConnect', kind: 'status', text: next === 'Completed' ? 'Delivered. Enjoy your custom piece!' : 'The order was cancelled.', photo: '', at: now } } as any,
      }
    );
  }
}

function logCommission(level: string, message: string, details: string, userId: string) {
  getDb()
    .then((db) => db.collection('systemLogs').insertOne({ level, category: 'commission', message, details, userId, createdAt: new Date() }))
    .catch(() => undefined);
}
