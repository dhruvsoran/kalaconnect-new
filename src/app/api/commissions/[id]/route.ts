import { NextResponse } from 'next/server';
import { getRequester } from '@/lib/auth-server';
import { actOnCommission, getCommission } from '@/lib/commissions-server';

export const dynamic = 'force-dynamic';

const MAX_BODY = 1024 * 1024; // a message + one compressed photo

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getRequester(req);
  const res = await getCommission(id, user);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.code });
  return NextResponse.json({ data: res.data }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const len = Number(req.headers.get('content-length') || 0);
  if (len > MAX_BODY) return NextResponse.json({ error: 'Photo is too large.' }, { status: 413 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  const user = await getRequester(req);
  try {
    const res = await actOnCommission(id, user, body);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.code });
    return NextResponse.json({ data: res.data });
  } catch (e) {
    console.error('[commissions] action failed', e);
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
