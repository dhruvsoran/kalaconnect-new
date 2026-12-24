import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect, notFound } from 'next/navigation';
import { ObjectId } from 'mongodb';
import QRCode from 'qrcode';
import { ArrowLeft } from 'lucide-react';
import { getDb } from '@/lib/mongodb';
import { getUserFromToken } from '@/lib/auth-server';
import { getPassportsForOrder, issuePassportsForOrder, type PassportDoc } from '@/lib/passport';
import { isPassportCode } from '@/lib/passport-core';
import { Button } from '@/components/ui/button';
import { PrintButton } from '@/components/passport/print-button';
import { KalaConnectIcon } from '@/components/icons';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Kala Passport cards', robots: { index: false, follow: false } };

const SITE = 'https://www.kalaconnect.me';
const ISSUED_STATUSES = ['Confirmed', 'Shipped', 'Delivered'];

async function qrSvg(code: string): Promise<string> {
  // Only ever encodes our own verify URL for a validated code
  if (!isPassportCode(code)) return '';
  return QRCode.toString(`${SITE}/verify/${code}`, { type: 'svg', errorCorrectionLevel: 'M', margin: 0, color: { dark: '#2A1F1A', light: '#00000000' } });
}

function Card({ p, svg }: { p: PassportDoc; svg: string }) {
  const place = [p.craft?.heritage, p.craft?.origin].filter(Boolean).join(' · ');
  return (
    <article className="passport-card break-inside-avoid rounded-2xl border-2 border-primary/30 bg-[#FBF4EC] text-[#2A1F1A] p-5 flex flex-col gap-3">
      <header className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 font-headline font-bold text-lg text-[#B4411A]"><KalaConnectIcon className="h-5 w-5" /> कलाConnect</span>
        <span className="text-[10px] uppercase tracking-[0.25em] font-semibold text-[#26306B]">Kala Passport</span>
      </header>
      <div className="flex gap-4">
        <div className="flex-1 min-w-0 space-y-1">
          <p className="font-headline font-bold leading-tight">{p.productName}</p>
          <p className="text-sm">Handmade by <strong>{p.artisanName}</strong></p>
          {place && <p className="text-xs text-[#6b5a4e]">{place}</p>}
          {p.craft?.materials && <p className="text-xs text-[#6b5a4e]">{p.craft.materials}</p>}
        </div>
        <div className="h-24 w-24 shrink-0" aria-label={`QR code for ${p.code}`} role="img" dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
      {p.gift?.isGift && (p.gift.message || p.gift.recipientName) && (
        <blockquote className="rounded-lg bg-white/70 border border-[#eadccb] p-3 text-sm italic whitespace-pre-line">
          {p.gift.recipientName && <span className="not-italic font-semibold block mb-1">For {p.gift.recipientName}</span>}
          {p.gift.message}
        </blockquote>
      )}
      <footer className="flex items-end justify-between gap-2 text-[11px] text-[#6b5a4e]">
        <span>Scan to see who made this piece and how.<br />Or visit kalaconnect.me/verify</span>
        <span className="font-mono text-xs font-semibold tracking-wider text-[#2A1F1A]">{p.code}</span>
      </footer>
    </article>
  );
}

export default async function PassportCardsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = (await cookies()).get('auth_token')?.value;
  const user = await getUserFromToken(token);
  if (!user) redirect(`/login?returnTo=${encodeURIComponent(`/orders/${id}/passport`)}`);
  if (!ObjectId.isValid(id)) notFound();

  const db = await getDb();
  const order = await db.collection('orders').findOne({ _id: new ObjectId(id) });
  if (!order) notFound();
  const uid = user._id.toString();
  const isAdmin = user.role === 'admin';
  const isBuyer = order.buyerId === uid;
  const isArtisan = (order.items || []).some((i: any) => i?.artisanId === uid);
  if (!isAdmin && !isBuyer && !isArtisan) notFound(); // don't reveal that the order exists

  if (!ISSUED_STATUSES.includes(order.status)) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-headline font-bold">Passports aren&apos;t ready yet</h1>
        <p className="text-muted-foreground">
          {order.status === 'Cancelled'
            ? 'This order was cancelled, so no Kala Passport was issued.'
            : 'A Kala Passport is issued for each piece once the artisan confirms the order.'}
        </p>
        <Button asChild variant="outline"><Link href="/dashboard/orders">Back to orders</Link></Button>
      </div>
    );
  }

  let passports = await getPassportsForOrder(id);
  if (passports.length === 0) {
    // Orders confirmed before passports existed get theirs the first time someone looks
    await issuePassportsForOrder(order);
    passports = await getPassportsForOrder(id);
  }
  // Artisans only see the cards for their own pieces
  if (!isAdmin && !isBuyer) passports = passports.filter((p) => p.artisanId === uid);
  const cards = await Promise.all(passports.map(async (p) => ({ p, svg: await qrSvg(p.code) })));

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 print:p-0 print:max-w-none">
      <div className="print:hidden mb-6 space-y-3">
        <Link href="/dashboard/orders" className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1"><ArrowLeft className="h-4 w-4" /> Orders</Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-headline font-bold">Kala Passport cards · {order.orderId}</h1>
            <p className="text-sm text-muted-foreground">
              {isArtisan && !isBuyer ? 'Print and put one card in the parcel with each piece.' : 'Each card proves your piece is genuine. Scan the QR code to see how it was made.'}
            </p>
          </div>
          <PrintButton />
        </div>
      </div>
      {cards.length === 0 ? (
        <p className="text-muted-foreground">No passports for this order.</p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 print:grid-cols-2 print:gap-4">
          {cards.map(({ p, svg }) => (
            <div key={p.code} className="space-y-2">
              <Card p={p} svg={svg} />
              <Link href={`/verify/${p.code}`} className="print:hidden text-xs text-primary hover:underline">Open verification page →</Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
