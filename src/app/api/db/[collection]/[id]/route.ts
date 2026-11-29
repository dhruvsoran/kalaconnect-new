import { NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { getDb } from '@/lib/mongodb';
import { getRequester } from '@/lib/auth-server';
import { sanitizeInput, sanitizeMultiline } from '@/lib/validation';
import { buildProductFields } from '@/lib/product-validation';
import { isDataUri, lineItemsWithImageUrls, parseDataUri, withImageUrls } from '@/lib/product-images';
import { ORDER_STATUSES, canArtisanUpdateOrder } from '@/lib/order-rules';

const ALLOWED_COLLECTIONS = ['users', 'orders', 'products', 'carts', 'likes', 'comments', 'contactMessages', 'systemLogs'];
const MAX_AVATAR_BYTES = 300 * 1024;

function toObjectId(id: string) {
  if (!ObjectId.isValid(id)) return null;
  try {
    return new ObjectId(id);
  } catch {
    return null;
  }
}

function idOf(user: any): string {
  return user?._id?.toString?.() || '';
}

function str(value: unknown, max = 1000): string {
  return typeof value === 'string' ? sanitizeInput(value, max) : '';
}

function forbidden() {
  return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}

function validateAvatar(value: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (value === '' || value === null) return { ok: true, value: '' };
  if (typeof value !== 'string') return { ok: false, error: 'Invalid avatar' };
  if (isDataUri(value)) {
    const parsed = parseDataUri(value);
    if (!parsed) return { ok: false, error: 'Avatar must be a JPG, PNG or WebP image' };
    if (parsed.bytes.length > MAX_AVATAR_BYTES) return { ok: false, error: 'Avatar is too large (max 300 KB)' };
    return { ok: true, value };
  }
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:' || value.length > 2048) return { ok: false, error: 'Avatar URL must use https' };
    return { ok: true, value };
  } catch {
    return { ok: false, error: 'Invalid avatar' };
  }
}

export async function GET(req: Request, { params }: { params: Promise<{ collection: string; id: string }> }) {
  const { collection, id } = await params;
  if (!ALLOWED_COLLECTIONS.includes(collection)) {
    return NextResponse.json({ error: 'Collection not accessible' }, { status: 403 });
  }
  const oid = toObjectId(id);
  if (!oid) return NextResponse.json({ data: null }, { status: 404 });

  const db = await getDb();
  const col = db.collection(collection);
  const requester = await getRequester(req);
  const item = await col.findOne({ _id: oid });
  if (!item) return NextResponse.json({ data: null }, { status: 404 });

  if (collection === 'users') {
    const ownerId = item._id?.toString?.();
    if (requester && (requester.role === 'admin' || idOf(requester) === ownerId)) {
      return NextResponse.json({ data: { id: ownerId, email: item.email, role: item.role || 'buyer', name: item.name || null, avatar: item.avatar || null } });
    }
    return NextResponse.json({ data: { id: ownerId, name: item.name || null, avatar: item.avatar || null } });
  }

  if (collection === 'products') {
    const isOwner = !!requester && (requester.role === 'admin' || idOf(requester) === item.artisanId);
    if (item.status !== 'Active' && !isOwner) {
      return NextResponse.json({ data: null }, { status: 404 });
    }
    const data = withImageUrls({ id: item._id.toString(), ...item, _id: undefined }, item._id.toString());
    return NextResponse.json({ data });
  }

  if (!requester) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  if (collection === 'orders') {
    if (requester.role !== 'admin') {
      if (requester.role === 'artisan') {
        const hasOwnProduct = item.items?.some((i: any) => i.artisanId === idOf(requester));
        if (!hasOwnProduct && item.buyerId !== idOf(requester)) return forbidden();
      } else if (item.buyerId !== idOf(requester)) {
        return forbidden();
      }
    }
    return NextResponse.json({ data: { id: item._id.toString(), ...item, _id: undefined, items: lineItemsWithImageUrls(item.items) } });
  }

  if ((collection === 'contactMessages' || collection === 'systemLogs') && requester.role !== 'admin') {
    return forbidden();
  }
  if (collection === 'carts' && requester.role !== 'admin' && (item as any).userId !== idOf(requester)) {
    return forbidden();
  }

  return NextResponse.json({ data: { id: item._id?.toString?.(), ...item, _id: undefined } });
}

async function updateProduct(col: any, oid: ObjectId, requester: any, body: any) {
  const item = await col.findOne({ _id: oid });
  if (!item) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (requester.role !== 'admin' && item.artisanId !== idOf(requester)) return forbidden();
  const built = buildProductFields(body, { partial: true });
  if (!built.ok) return NextResponse.json({ error: built.error }, { status: 400 });
  await col.updateOne({ _id: oid }, { $set: { ...built.fields, updatedAt: new Date() } });
  return NextResponse.json({ ok: true });
}

export async function PUT(req: Request, { params }: { params: Promise<{ collection: string; id: string }> }) {
  const { collection, id } = await params;
  if (!ALLOWED_COLLECTIONS.includes(collection)) {
    return NextResponse.json({ error: 'Collection not accessible' }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  const oid = toObjectId(id);
  if (!oid) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const requester = await getRequester(req);
  if (!requester) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = await getDb();
  const col = db.collection(collection);

  if (collection === 'users') {
    // Only the account owner (or an admin) may edit a profile
    if (requester.role !== 'admin' && idOf(requester) !== oid.toString()) return forbidden();

    // Profile-field allowlist — never password/email/role/verification state
    const update: Record<string, any> = {};
    if (body.name !== undefined) update.name = str(body.name, 100);
    if (body.location !== undefined) update.location = str(body.location, 150);
    if (body.heritage !== undefined) update.heritage = sanitizeMultiline(String(body.heritage ?? ''), 1000);
    if (body.story !== undefined) update.story = sanitizeMultiline(String(body.story ?? ''), 3000);
    if (body.phone !== undefined) update.phone = str(body.phone, 20);
    if (body.address !== undefined) update.address = sanitizeMultiline(String(body.address ?? ''), 500);
    if (body.avatar !== undefined) {
      const avatar = validateAvatar(body.avatar);
      if (!avatar.ok) return NextResponse.json({ error: avatar.error }, { status: 400 });
      update.avatar = avatar.value;
    }
    if (Object.keys(update).length === 0) {
      return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
    }
    const res = await col.updateOne({ _id: oid }, { $set: { ...update, updatedAt: new Date() } });
    if (res.matchedCount === 0) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ ok: true });
  }

  if (collection === 'products') {
    return updateProduct(col, oid, requester, body);
  }

  if (collection === 'orders') {
    if (requester.role !== 'admin') return forbidden();
    const update: Record<string, any> = {};
    if (body.status !== undefined) {
      if (!ORDER_STATUSES.includes(body.status)) return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
      update.status = body.status;
    }
    if (body.trackingNumber !== undefined) update.trackingNumber = str(body.trackingNumber, 50);
    if (body.note !== undefined) update.note = str(body.note, 500);
    if (Object.keys(update).length === 0) return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
    await col.updateOne({ _id: oid }, { $set: { ...update, updatedAt: new Date() } });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Updates not supported for this collection' }, { status: 403 });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ collection: string; id: string }> }) {
  const { collection, id } = await params;
  if (!ALLOWED_COLLECTIONS.includes(collection)) {
    return NextResponse.json({ error: 'Collection not accessible' }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  const oid = toObjectId(id);
  if (!oid) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const requester = await getRequester(req);
  if (!requester) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = await getDb();
  const col = db.collection(collection);

  if (collection === 'orders') {
    const item = await col.findOne({ _id: oid });
    if (!item) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    if (requester.role !== 'admin' && requester.role !== 'artisan') return forbidden();
    if (requester.role === 'artisan') {
      const check = canArtisanUpdateOrder(item, idOf(requester));
      if (!check.ok) return NextResponse.json({ error: check.error }, { status: 403 });
    }

    const status = body.status ?? item.status;
    if (!ORDER_STATUSES.includes(status)) return NextResponse.json({ error: 'Invalid status' }, { status: 400 });

    const now = new Date();
    await col.updateOne(
      { _id: oid },
      {
        $set: { status, updatedAt: now },
        $push: { statusHistory: { status, timestamp: now, updatedBy: idOf(requester), updatedByRole: requester.role, note: typeof body.note === 'string' ? sanitizeInput(body.note, 200) : '' } } as any,
      }
    );

    try {
      await db.collection('systemLogs').insertOne({
        level: status === 'Cancelled' ? 'warn' : 'info',
        category: 'order',
        message: `Order status updated to ${status}`,
        details: `Order ID: ${item.orderId || id}, Updated by: ${requester.name || requester.email} (${requester.role})`,
        userId: idOf(requester),
        userEmail: requester.email,
        userRole: requester.role,
        createdAt: new Date(),
      });
    } catch { /* silent */ }

    return NextResponse.json({ ok: true });
  }

  if (collection === 'products') {
    return updateProduct(col, oid, requester, body);
  }

  return forbidden();
}

export async function DELETE(req: Request, { params }: { params: Promise<{ collection: string; id: string }> }) {
  const { collection, id } = await params;
  if (!ALLOWED_COLLECTIONS.includes(collection)) {
    return NextResponse.json({ error: 'Collection not accessible' }, { status: 403 });
  }
  const oid = toObjectId(id);
  if (!oid) return NextResponse.json({ error: 'Invalid id' }, { status: 400 });

  const requester = await getRequester(req);
  if (!requester) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = await getDb();
  const col = db.collection(collection);
  const item = await col.findOne({ _id: oid });
  if (!item) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  if (requester.role !== 'admin') {
    if (collection === 'products') {
      if (item.artisanId !== idOf(requester)) return forbidden();
    } else if (collection === 'likes' || collection === 'comments') {
      if (item.userId !== idOf(requester)) return forbidden();
    } else {
      return forbidden();
    }
  }

  await col.deleteOne({ _id: oid });

  if (collection === 'products' || collection === 'orders') {
    try {
      await db.collection('systemLogs').insertOne({
        level: 'warn',
        category: collection === 'products' ? 'product' : 'order',
        message: `${collection.slice(0, -1)} deleted: ${item.name || item.orderId || id}`,
        details: `Deleted by: ${requester.name || requester.email} (${requester.role})`,
        userId: idOf(requester),
        userEmail: requester.email,
        userRole: requester.role,
        createdAt: new Date(),
      });
    } catch { /* silent */ }
  }

  return NextResponse.json({ ok: true });
}
