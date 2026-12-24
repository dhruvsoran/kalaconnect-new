import { NextResponse } from 'next/server';
import { getRequester } from '@/lib/auth-server';
import { createCommission, listCommissions } from '@/lib/commissions-server';

export const dynamic = 'force-dynamic';

const MAX_BODY = 2 * 1024 * 1024; // brief + up to 2 compressed reference photos

export async function GET(req: Request) {
  const user = await getRequester(req);
  const res = await listCommissions(user);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.code });
  return NextResponse.json({ data: res.data }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  const len = Number(req.headers.get('content-length') || 0);
  if (len > MAX_BODY) return NextResponse.json({ error: 'Request is too large. Use smaller photos.' }, { status: 413 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  const user = await getRequester(req);
  try {
    const res = await createCommission(user, body);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.code });
    return NextResponse.json({ data: res.data }, { status: 201 });
  } catch (e) {
    console.error('[commissions] create failed', e);
    return NextResponse.json({ error: 'Could not send your request. Please try again.' }, { status: 500 });
  }
}
