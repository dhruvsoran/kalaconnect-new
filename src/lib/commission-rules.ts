// Commission (custom order) rules shared by the API, the UI and tests. Pure.
//
// Requested ─quote→ Quoted ─accept→ InProgress ─ready→ Ready ─(order delivered)→ Completed
//     │                │                 │                 │
//     └─decline/cancel─┘                 └──(order cancelled before shipping)──→ Cancelled

export const COMMISSION_STATUSES = ['Requested', 'Quoted', 'InProgress', 'Ready', 'Completed', 'Declined', 'Cancelled'] as const;
export type CommissionStatus = (typeof COMMISSION_STATUSES)[number];

export const COMMISSION_ACTIONS = ['quote', 'decline', 'accept', 'cancel', 'ready', 'message'] as const;
export type CommissionAction = (typeof COMMISSION_ACTIONS)[number];

export type CommissionActor = 'buyer' | 'artisan' | 'admin';

export const OCCASIONS = ['Wedding', 'Housewarming', 'Festival', 'Birthday', 'Anniversary', 'Corporate gift', 'Personal', 'Other'] as const;

export const COMMISSION_LIMITS = {
  titleMax: 120,
  briefMin: 20,
  briefMax: 2000,
  sizeMax: 100,
  messageMax: 1000,
  quoteNoteMax: 600,
  minBudget: 300,
  maxBudget: 1_000_000,
  minPrice: 100,
  maxPrice: 1_000_000,
  minDays: 1,
  maxDays: 180,
  maxUpdates: 150,
  maxOpenPerPair: 3,
} as const;

export function isCommissionStatus(v: unknown): v is CommissionStatus {
  return typeof v === 'string' && (COMMISSION_STATUSES as readonly string[]).includes(v);
}

export function isCommissionAction(v: unknown): v is CommissionAction {
  return typeof v === 'string' && (COMMISSION_ACTIONS as readonly string[]).includes(v);
}

export function isTerminalCommission(status: unknown): boolean {
  return status === 'Completed' || status === 'Declined' || status === 'Cancelled';
}

/**
 * Which status an action moves a commission to, for this actor — or null when
 * the action isn't allowed. `message` keeps the status unchanged.
 * Admins can message and cancel open requests, but never quote or accept on
 * someone's behalf.
 */
export function nextCommissionStatus(current: unknown, action: unknown, actor: CommissionActor): CommissionStatus | null {
  if (!isCommissionStatus(current) || !isCommissionAction(action)) return null;
  const s = current;
  switch (action) {
    case 'quote':
      return actor === 'artisan' && (s === 'Requested' || s === 'Quoted') ? 'Quoted' : null;
    case 'decline':
      return actor === 'artisan' && (s === 'Requested' || s === 'Quoted') ? 'Declined' : null;
    case 'accept':
      return actor === 'buyer' && s === 'Quoted' ? 'InProgress' : null;
    case 'cancel':
      // After acceptance there is a real order; it is cancelled through the order instead
      return (actor === 'buyer' || actor === 'admin') && (s === 'Requested' || s === 'Quoted') ? 'Cancelled' : null;
    case 'ready':
      return actor === 'artisan' && s === 'InProgress' ? 'Ready' : null;
    case 'message':
      return isTerminalCommission(s) ? null : s;
    default:
      return null;
  }
}

/** What the commission becomes when its order changes status (null = no change). */
export function commissionStatusForOrder(current: unknown, orderStatus: unknown): CommissionStatus | null {
  if (!isCommissionStatus(current) || isTerminalCommission(current)) return null;
  if (current !== 'InProgress' && current !== 'Ready') return null;
  if (orderStatus === 'Delivered') return 'Completed';
  if (orderStatus === 'Cancelled') return 'Cancelled';
  return null;
}

/** Parse a yyyy-mm-dd "needed by" date; must be 3–365 days from `now`. */
export function parseNeededBy(value: unknown, now = new Date()): { ok: true; date: Date | null } | { ok: false; error: string } {
  if (value === undefined || value === null || value === '') return { ok: true, date: null };
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return { ok: false, error: 'Invalid date.' };
  const d = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return { ok: false, error: 'Invalid date.' };
  const day = 24 * 60 * 60 * 1000;
  const diff = d.getTime() - now.getTime();
  if (diff < 3 * day - day) return { ok: false, error: 'Please allow the artisan at least 3 days.' };
  if (diff > 366 * day) return { ok: false, error: 'Please pick a date within a year.' };
  return { ok: true, date: d };
}

export function statusLabel(s: CommissionStatus): string {
  return s === 'InProgress' ? 'In progress' : s;
}
