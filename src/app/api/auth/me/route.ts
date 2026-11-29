import { NextResponse } from 'next/server';
import { extractToken, getUserFromToken, issueToken } from '@/lib/auth-server';

export async function GET(req: Request) {
  const auth = req.headers.get('authorization') || '';
  const viaBearer = auth.startsWith('Bearer ') && auth.slice(7).trim() && !['null', 'undefined'].includes(auth.slice(7).trim());
  const token = extractToken(req);
  if (!token) return NextResponse.json({ user: null });

  const user = await getUserFromToken(token);
  if (!user) return NextResponse.json({ user: null });

  const response: Record<string, any> = {
    user: {
      id: user._id.toString(),
      email: user.email,
      name: user.name || null,
      role: user.role || 'buyer',
      emailVerified: user.emailVerified !== false,
      avatar: user.avatar || null,
      location: user.location || null,
      story: user.story || null,
      heritage: user.heritage || null,
      phone: user.phone || null,
      address: user.address || null,
      hasPassword: !!(user.password && user.password !== ''),
    },
  };

  // Cookie-authenticated (Google OAuth / email-verification) clients get a
  // bearer token so the existing Authorization-header calls keep working
  if (!viaBearer) {
    response.token = issueToken(user);
  }

  return NextResponse.json(response, { headers: { 'Cache-Control': 'private, no-store' } });
}
