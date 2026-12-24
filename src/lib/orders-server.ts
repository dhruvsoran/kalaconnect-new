import { ObjectId } from 'mongodb';
import { getDb } from '@/lib/mongodb';
import { artisanShare, canArtisanUpdateOrder, canTransition, isOrderStatus, type OrderStatus } from '@/lib/order-rules';
import { issuePassportsForOrder, revokePassportsForOrder } from '@/lib/passport';
import { syncCommissionFromOrder } from '@/lib/commissions-server';

type Actor = { id: string; role: string; name?: string; email?: string };
type Line = { productId: string; quantity: number };

/**
 * Atomically take stock for each line. Products without a numeric `stock`
 * field are treated as untracked. If any line can't be fulfilled, everything
 * already taken is put back and the failing product is reported.
 */
export async function reserveStock(lines: Line[]): Promise<{ ok: true } | { ok: false; productId: string; available: number }> {
  const db = await getDb();
  const products = db.collection('products');
  const taken: Line[] = [];
  for (const line of lines) {
    const _id = new ObjectId(line.productId);
    const res = await products.updateOne(
      { _id, stock: { $type: 'number', $gte: line.quantity } },
      { $inc: { stock: -line.quantity } }
    );
    if (res.modifiedCount === 1) {
      taken.push(line);
      continue;
    }
    const p = await products.findOne({ _id }, { projection: { stock: 1 } });
    if (p && typeof p.stock !== 'number') continue; // untracked stock
    await releaseStock(taken);
    return { ok: false, productId: line.productId, available: typeof p?.stock === 'number' ? Math.max(0, p.stock) : 0 };
  }
  return { ok: true };
}

export async function releaseStock(lines: Line[]) {
  if (lines.length === 0) return;
  const db = await getDb();
  const products = db.collection('products');
  for (const line of lines) {
    if (!ObjectId.isValid(line.productId)) continue;
    await products.updateOne(
      { _id: new ObjectId(line.productId), stock: { $type: 'number' } },
      { $inc: { stock: line.quantity } }
    );
  }
}

/** Merge duplicate products into one line each (quantities summed). */
export function mergeLines(items: Array<{ productId: string; quantity: number }>): Line[] {
  const map = new Map<string, number>();
  for (const it of items) map.set(it.productId, (map.get(it.productId) || 0) + it.quantity);
  return [...map.entries()].map(([productId, quantity]) => ({ productId, quantity }));
}

/** What an artisan is allowed to see of an order: only their own lines and their share. */
export function artisanView(order: any, artisanId: string) {
  const items = (order.items || []).filter((i: any) => i?.artisanId === artisanId);
  const share = artisanShare(order.items, artisanId);
  const mixed = items.length !== (order.items || []).length;
  return { ...order, items, subtotal: share, total: share, hasOtherArtisans: mixed };
}

/**
 * Single code path for every order status change (API route, server action,
 * admin panel). Enforces who may change what, the allowed transitions, an
 * optimistic lock on the current status, and puts stock back on cancellation.
 */
export async function changeOrderStatus(params: {
  orderId: string;
  status: unknown;
  actor: Actor;
  note?: unknown;
}): Promise<{ ok: true; order: any } | { ok: false; error: string; code: number }> {
  const { orderId, status, actor } = params;
  if (!isOrderStatus(status)) return { ok: false, error: 'Invalid status.', code: 400 };
  if (typeof orderId !== 'string' || !ObjectId.isValid(orderId)) return { ok: false, error: 'Order not found.', code: 404 };

  const db = await getDb();
  const orders = db.collection('orders');
  const _id = new ObjectId(orderId);
  const order = await orders.findOne({ _id });
  if (!order) return { ok: false, error: 'Order not found.', code: 404 };

  // Who may touch this order at all?
  if (actor.role === 'artisan') {
    const check = canArtisanUpdateOrder(order, actor.id);
    if (!check.ok) return { ok: false, error: check.error, code: 403 };
  } else if (actor.role === 'buyer') {
    if (order.buyerId !== actor.id) return { ok: false, error: 'Order not found.', code: 404 };
  } else if (actor.role !== 'admin') {
    return { ok: false, error: 'Forbidden.', code: 403 };
  }

  const current = order.status || 'Processing';
  if (current === status) return { ok: true, order };
  if (!canTransition(current, status, actor.role)) {
    const msg = actor.role === 'buyer'
      ? 'This order can no longer be cancelled because it has already shipped.'
      : `An order that is ${current} can't be changed to ${status}.`;
    return { ok: false, error: msg, code: 409 };
  }

  const now = new Date();
  const note = typeof params.note === 'string' ? params.note.replace(/[<>]/g, '').slice(0, 200) : '';
  // Optimistic lock: only apply if nobody changed the status in the meantime
  const updated = await orders.findOneAndUpdate(
    { _id, status: current },
    {
      $set: { status: status as OrderStatus, updatedAt: now },
      $push: {
        statusHistory: {
          status, timestamp: now,
          updatedBy: actor.name || actor.email || actor.id,
          updatedByRole: actor.role,
          note,
        },
      } as any,
    },
    { returnDocument: 'after' }
  );
  if (!updated) return { ok: false, error: 'This order was just updated by someone else. Please refresh.', code: 409 };

  // Put reserved stock back when an order is cancelled
  if (status === 'Cancelled' && order.stockReserved) {
    await releaseStock(
      mergeLines((order.items || []).map((i: any) => ({ productId: String(i.productId || ''), quantity: Number(i.quantity) || 1 })))
    );
  }

  await afterOrderStatusChange(updated, status as OrderStatus);

  try {
    await db.collection('systemLogs').insertOne({
      level: status === 'Cancelled' ? 'warn' : 'info',
      category: 'order',
      message: `Order status updated to ${status}`,
      details: `Order ID: ${order.orderId || orderId}, ${current} → ${status}, by ${actor.name || actor.email || actor.id} (${actor.role})`,
      userId: actor.id, userEmail: actor.email || '', userRole: actor.role,
      createdAt: now,
    });
  } catch { /* logging is best-effort */ }

  return { ok: true, order: { ...updated, _id: updated._id.toString() } };
}

/**
 * Side effects of a status change. Each one is best-effort: a failure here
 * must never undo or block the status change itself.
 * - Confirmed/Shipped/Delivered: make sure every piece has a Kala Passport
 * - Cancelled: revoke the passports, so a cancelled piece can't be passed off as sold
 * - Commission orders: keep the commission in step with its order
 */
export async function afterOrderStatusChange(order: any, status: OrderStatus) {
  try {
    if (status === 'Confirmed' || status === 'Shipped' || status === 'Delivered') {
      await issuePassportsForOrder(order);
    } else if (status === 'Cancelled') {
      await revokePassportsForOrder(order._id.toString(), 'Order cancelled');
    }
  } catch (e) {
    console.error('[passport] could not update passports for order', order?.orderId, e);
  }
  try {
    await syncCommissionFromOrder(order, status);
  } catch (e) {
    console.error('[commission] could not sync commission for order', order?.orderId, e);
  }
}
