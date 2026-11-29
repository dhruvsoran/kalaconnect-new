// Shared (client + server) marketplace rules for orders. No server imports here.

export const ORDER_STATUSES = ['Processing', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type ActorRole = 'buyer' | 'artisan' | 'admin';

const FLOW: OrderStatus[] = ['Processing', 'Confirmed', 'Shipped', 'Delivered'];
const CANCELLABLE: OrderStatus[] = ['Processing', 'Confirmed'];

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === 'string' && (ORDER_STATUSES as readonly string[]).includes(value);
}

/** Delivered and Cancelled orders are final. */
export function isTerminalStatus(status: unknown): boolean {
  return status === 'Delivered' || status === 'Cancelled';
}

/**
 * Which statuses a given role may move an order to from `current`.
 * - buyer:   cancel only, and only before the parcel ships
 * - artisan: move forward (Processing → Confirmed → Shipped → Delivered),
 *            or cancel before shipping
 * - admin:   any status, but Delivered/Cancelled orders are final
 */
export function allowedNextStatuses(current: unknown, role: ActorRole | string | undefined): OrderStatus[] {
  const cur: OrderStatus = isOrderStatus(current) ? current : 'Processing';
  if (isTerminalStatus(cur)) return [];
  if (role === 'admin') return ORDER_STATUSES.filter((s) => s !== cur);
  const canCancel = CANCELLABLE.includes(cur);
  if (role === 'artisan') {
    const forward = FLOW.slice(FLOW.indexOf(cur) + 1);
    return canCancel ? [...forward, 'Cancelled'] : forward;
  }
  if (role === 'buyer') return canCancel ? ['Cancelled'] : [];
  return [];
}

export function canTransition(current: unknown, next: unknown, role: ActorRole | string | undefined): boolean {
  return isOrderStatus(next) && allowedNextStatuses(current, role).includes(next);
}

/**
 * An artisan may change an order's status only when every line item is theirs.
 * Orders that mix several artisans' items are progressed by an admin, so one
 * artisan can't mark another artisan's goods as shipped or cancelled.
 */
export function canArtisanUpdateOrder(order: any, artisanId: string): { ok: true } | { ok: false; error: string } {
  const items: any[] = Array.isArray(order?.items) ? order.items : [];
  if (!artisanId || items.length === 0 || !items.some((i) => i?.artisanId === artisanId)) {
    return { ok: false, error: 'You can only update orders containing your own products.' };
  }
  if (!items.every((i) => i?.artisanId === artisanId)) {
    return { ok: false, error: 'This order includes items from other artisans. Please contact the KalaConnect team to update it.' };
  }
  return { ok: true };
}

/** Money that actually counts: cancelled orders are excluded. */
export function orderValue(order: any): number {
  if (!order || order.status === 'Cancelled') return 0;
  const raw = order.total;
  const n = typeof raw === 'number' ? raw : parseFloat(String(raw ?? '').replace(/[^0-9.]+/g, ''));
  return Number.isFinite(n) ? n : 0;
}

/** An artisan's share of an order = only their own line items. */
export function artisanShare(items: any[] | undefined, artisanId: string): number {
  if (!Array.isArray(items)) return 0;
  return items
    .filter((i) => i?.artisanId === artisanId)
    .reduce((sum, i) => sum + (Number(i?.price) || 0) * (Number(i?.quantity) || 1), 0);
}
