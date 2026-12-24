// Kala Passport: pure helpers shared by server code and tests.
// No database or Next.js imports here.
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';

// Crockford base32 (no I, L, O, U) — easy to read aloud and type from a card
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_RE = /^KC-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;

/**
 * A new public passport code, e.g. "KC-7Q2M-X9TB-4HRA".
 * 12 random base32 characters = 60 bits, so codes can't be guessed or enumerated.
 */
export function newPassportCode(): string {
  const bytes = randomBytes(12);
  let out = '';
  for (let i = 0; i < 12; i++) out += ALPHABET[bytes[i] & 31];
  return `KC-${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8, 12)}`;
}

/** Normalise what a person typed (lower case, spaces, O for 0…) into a code. */
export function normalizePassportCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const raw = input.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  const body = raw.startsWith('KC') ? raw.slice(2) : raw;
  if (body.length !== 12) return null;
  const code = `KC-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
  return CODE_RE.test(code) ? code : null;
}

export function isPassportCode(value: unknown): value is string {
  return typeof value === 'string' && CODE_RE.test(value);
}

export type PassportSignedFields = {
  code: string;
  orderRef: string;
  itemIndex: number;
  unit: number;
  artisanId: string;
  productName: string;
  issuedAt: Date | string;
};

/** Stable string that the signature covers. Changing any field breaks the signature. */
export function canonicalPassport(f: PassportSignedFields): string {
  const issued = new Date(f.issuedAt).toISOString();
  return ['v1', f.code, f.orderRef, f.itemIndex, f.unit, f.artisanId, f.productName, issued].join('|');
}

export function signPassport(f: PassportSignedFields, secret: string): string {
  return createHmac('sha256', secret).update(canonicalPassport(f)).digest('hex');
}

export function verifyPassportSignature(f: PassportSignedFields, signature: unknown, secret: string): boolean {
  if (typeof signature !== 'string' || !/^[0-9a-f]{64}$/.test(signature)) return false;
  const expected = Buffer.from(signPassport(f, secret), 'hex');
  const given = Buffer.from(signature, 'hex');
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** One passport per physical piece, but never more than this per order line. */
export const MAX_PASSPORTS_PER_LINE = 20;
