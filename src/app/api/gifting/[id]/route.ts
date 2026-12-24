import { NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { getDb } from '@/lib/mongodb';
import { getRequester } from '@/lib/auth-server';
import { ENQUIRY_STATUSES } from '@/lib/gifting';
import { sanitizeMultiline } from '@/lib/validation';

export const dynamic = 'force-dynamic';

// Admin only: update an enquiry's status / internal notes.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getRequester(req);
  if (!user || user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { id } = await params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const body = await req.json().catch(() => null);
  const set: Record<string, any> = { updatedAt: new Date() };
  if (body?.status !== undefined) {
    if (!(ENQUIRY_STATUSES as readonly string[]).includes(body.status)) return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    set.status = body.status;
  }
  if (body?.notes !== undefined) set.notes = typeof body.notes === 'string' ? sanitizeMultiline(body.notes, 2000) : '';
  const db = await getDb();
  const res = await db.collection('giftingEnquiries').updateOne({ _id: new ObjectId(id) }, { $set: set });
  if (!res.matchedCount) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
