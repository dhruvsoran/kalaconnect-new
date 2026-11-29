export const ORDER_STATUSES = ['Processing', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === 'string' && (ORDER_STATUSES as readonly string[]).includes(value);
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
