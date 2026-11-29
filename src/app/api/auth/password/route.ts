import { NextResponse } from 'next/server';
import { getDb } from '@/lib/mongodb';
import { hashPassword, verifyPassword } from '@/lib/password';
import { getRequester, issueToken } from '@/lib/auth-server';
import { checkRateLimit } from '@/lib/rate-limit';
import { validatePassword } from '@/lib/password-validation';

export async function POST(req: Request) {
  const requester = await getRequester(req);
  if (!requester) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const payload = { email: requester.email as string };

  const rl = await checkRateLimit(`password-change:${requester._id.toString()}`, 5, 600);
  if (!rl.success) return NextResponse.json({ error: 'Too many attempts. Please try again later.' }, { status: 429 });

  const { currentPassword, newPassword } = await req.json().catch(() => ({}));
  if (typeof newPassword !== 'string' || !newPassword) return NextResponse.json({ error: 'New password is required' }, { status: 400 });

  const passwordCheck = validatePassword(newPassword);
  if (!passwordCheck.valid) {
    return NextResponse.json({ error: 'Password does not meet requirements', requirements: passwordCheck.errors }, { status: 400 });
  }

  const db = await getDb();
  const users = db.collection('users');
  const user = await users.findOne({ email: payload.email });
  if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });

  if (user.password && user.password !== '') {
    if (!currentPassword) return NextResponse.json({ error: 'Current password is required' }, { status: 400 });
    if (typeof currentPassword !== 'string' || !verifyPassword(currentPassword, user.password)) {
      return NextResponse.json({ error: 'Current password is incorrect' }, { status: 403 });
    }
  }

  const hash = hashPassword(newPassword);
  // Bump tokenVersion so every other session is signed out
  const tokenVersion = (user.tokenVersion ?? 0) + 1;
  await users.updateOne(
    { _id: user._id },
    { $set: { password: hash, tokenVersion }, $unset: { authProvider: '' } }
  );

  // Keep *this* session alive with a fresh token
  const token = issueToken({ ...user, tokenVersion } as any);
  const res = NextResponse.json({ message: 'Password updated successfully', token });
  res.cookies.set('auth_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7,
    path: '/',
  });
  return res;
}
