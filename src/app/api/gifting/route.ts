import { NextResponse } from 'next/server';
import { getDb } from '@/lib/mongodb';
import { getClientIp, getRequester } from '@/lib/auth-server';
import { checkRateLimit } from '@/lib/rate-limit';
import { parseGiftingEnquiry } from '@/lib/gifting';
import { sendNotification, teamInbox } from '@/lib/notify';

export const dynamic = 'force-dynamic';

// Public: anyone can send a bulk gifting enquiry.
export async function POST(req: Request) {
  const len = Number(req.headers.get('content-length') || 0);
  if (len > 20 * 1024) return NextResponse.json({ error: 'Request too large' }, { status: 413 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid request' }, { status: 400 });

  // Honeypot: a hidden field people never see. Bots fill it; pretend it worked.
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    return NextResponse.json({ ok: true });
  }
  // Bots submit instantly; people take a few seconds to fill the form
  const startedAt = Number(body.startedAt);
  if (Number.isFinite(startedAt) && Date.now() - startedAt < 3000) {
    return NextResponse.json({ ok: true });
  }

  const ip = getClientIp(req);
  const rl = await checkRateLimit(`gifting:ip:${ip}`, 3, 3600);
  if (!rl.success) return NextResponse.json({ error: 'Too many enquiries. Please try again later or email us.' }, { status: 429 });

  const parsed = parseGiftingEnquiry(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const e = parsed.data;

  const perEmail = await checkRateLimit(`gifting:email:${e.email}`, 3, 24 * 3600);
  if (!perEmail.success) return NextResponse.json({ error: 'We already have your enquiry. Our team will contact you soon.' }, { status: 429 });

  const requester = await getRequester(req).catch(() => null);
  const db = await getDb();
  const now = new Date();
  const ref = `GE-${now.getTime().toString(36).toUpperCase()}`;
  await db.collection('giftingEnquiries').insertOne({
    ...e, ref, status: 'New', userId: requester?._id?.toString?.() || null, notes: '', createdAt: now, updatedAt: now,
  });

  // Only the team is emailed. No auto-reply to the submitted address, so the
  // form can't be used to send email to strangers.
  await sendNotification({
    to: teamInbox(),
    subject: `Gifting enquiry ${ref}: ${e.quantity} pcs, ${e.occasion}`,
    title: 'New bulk gifting enquiry',
    intro: `${e.name}${e.company ? ` (${e.company})` : ''} wants ${e.quantity} pieces at about ₹${e.budgetPerPiece.toLocaleString('en-IN')} each.`,
    rows: [['Reference', ref], ['Email', e.email], ['Phone', e.phone], ['Occasion', e.occasion], ['City', e.city],
      ['Needed by', e.neededBy], ['Message', e.message]],
    cta: { label: 'Open admin panel', path: '/admin' },
  });
  return NextResponse.json({ ok: true, ref }, { status: 201 });
}

// Admin only: list enquiries.
export async function GET(req: Request) {
  const user = await getRequester(req);
  if (!user || user.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const db = await getDb();
  const items = await db.collection('giftingEnquiries').find({}).sort({ createdAt: -1 }).limit(500).toArray();
  return NextResponse.json(
    { data: items.map(({ _id, ...rest }) => ({ id: _id.toString(), ...rest })) },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
