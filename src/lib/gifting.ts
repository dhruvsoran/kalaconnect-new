// Bulk gifting enquiries (corporate, weddings, festivals). Pure validation,
// shared by the API route and tests.
import { sanitizeInput, sanitizeMultiline, validateEmail } from '@/lib/validation';

export const GIFT_OCCASIONS = ['Diwali / festive', 'Wedding', 'Corporate', 'Event / conference', 'Other'] as const;
export const ENQUIRY_STATUSES = ['New', 'Contacted', 'Quoted', 'Won', 'Lost'] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export const GIFTING_LIMITS = { minQty: 10, maxQty: 10_000, minBudget: 200, maxBudget: 100_000 } as const;

export type GiftingEnquiry = {
  name: string;
  company: string;
  email: string;
  phone: string;
  occasion: (typeof GIFT_OCCASIONS)[number];
  quantity: number;
  budgetPerPiece: number;
  neededBy: string;
  city: string;
  message: string;
};

function int(v: unknown): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(/[,\s₹]/g, '')) : NaN;
  return Number.isFinite(n) ? Math.round(n) : NaN;
}

export function parseGiftingEnquiry(body: any, now = new Date()): { ok: true; data: GiftingEnquiry } | { ok: false; error: string } {
  const name = sanitizeInput(String(body?.name ?? ''), 100);
  const company = sanitizeInput(String(body?.company ?? ''), 120);
  const email = sanitizeInput(String(body?.email ?? ''), 254).toLowerCase();
  const phoneRaw = String(body?.phone ?? '').replace(/[\s()-]/g, '');
  const city = sanitizeInput(String(body?.city ?? ''), 80);
  const message = sanitizeMultiline(String(body?.message ?? ''), 2000);
  const occasion = (GIFT_OCCASIONS as readonly string[]).includes(body?.occasion) ? body.occasion : null;
  const quantity = int(body?.quantity);
  const budgetPerPiece = int(body?.budgetPerPiece);

  if (name.length < 2) return { ok: false, error: 'Please enter your name.' };
  if (!validateEmail(email)) return { ok: false, error: 'Please enter a valid email.' };
  let phone = '';
  if (phoneRaw) {
    const m = /^(?:\+?91)?([6-9]\d{9})$/.exec(phoneRaw);
    if (!m) return { ok: false, error: 'Please enter a valid 10-digit Indian mobile number.' };
    phone = `+91${m[1]}`;
  }
  if (!occasion) return { ok: false, error: 'Please choose the occasion.' };
  if (!(quantity >= GIFTING_LIMITS.minQty && quantity <= GIFTING_LIMITS.maxQty)) {
    return { ok: false, error: `Bulk orders start at ${GIFTING_LIMITS.minQty} pieces (max ${GIFTING_LIMITS.maxQty.toLocaleString('en-IN')}).` };
  }
  if (!(budgetPerPiece >= GIFTING_LIMITS.minBudget && budgetPerPiece <= GIFTING_LIMITS.maxBudget)) {
    return { ok: false, error: `Budget per piece must be ₹${GIFTING_LIMITS.minBudget}–₹${GIFTING_LIMITS.maxBudget.toLocaleString('en-IN')}.` };
  }
  let neededBy = '';
  if (body?.neededBy) {
    if (typeof body.neededBy !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.neededBy)) return { ok: false, error: 'Invalid date.' };
    const d = new Date(`${body.neededBy}T00:00:00Z`);
    if (Number.isNaN(d.getTime()) || d.getTime() < now.getTime() - 24 * 3600 * 1000) return { ok: false, error: 'The date must be in the future.' };
    neededBy = body.neededBy;
  }
  return { ok: true, data: { name, company, email, phone, occasion, quantity, budgetPerPiece, neededBy, city, message } };
}
