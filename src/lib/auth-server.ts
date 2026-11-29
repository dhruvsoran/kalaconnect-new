import { getDb } from '@/lib/mongodb';
import { signToken, verifyToken } from '@/lib/jwt';

/**
 * Single source of truth for "who is calling this API?".
 *
 * - Accepts a Bearer token or the httpOnly `auth_token` cookie.
 * - Rejects tokens issued before the user's last password change/reset
 *   (`tokenVersion` mismatch), so old sessions die when a password changes.
 * - Rejects accounts whose email is not verified yet (unless `allowUnverified`).
 */
export function extractToken(req: Request): string | null {
  const auth = req.headers.get('authorization') || '';
  if (auth.startsWith('Bearer ')) {
    const t = auth.slice(7).trim();
    if (t && t !== 'null' && t !== 'undefined') return t;
  }
  const cookie = req.headers.get('cookie') || '';
  const match = cookie
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith('auth_token='));
  const value = match ? decodeURIComponent(match.slice('auth_token='.length)) : '';
  return value || null;
}

export async function getUserFromToken(token: string | null | undefined, opts: { allowUnverified?: boolean } = {}) {
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload?.email) return null;
  const db = await getDb();
  const user = await db.collection('users').findOne({ email: payload.email });
  if (!user) return null;
  if ((payload.tv ?? 0) !== (user.tokenVersion ?? 0)) return null;
  if (!opts.allowUnverified && user.emailVerified === false) return null;
  return user;
}

export async function getRequester(req: Request, opts: { allowUnverified?: boolean } = {}) {
  return getUserFromToken(extractToken(req), opts);
}

/** Issue a session JWT bound to the user's current tokenVersion. */
export function issueToken(user: any) {
  const sub = user.id || user._id?.toString?.() || '';
  return signToken({ sub, email: user.email, tv: user.tokenVersion ?? 0 });
}

export { getClientIp } from '@/lib/validation';
