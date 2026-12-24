import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { headers } from 'next/headers';
import { BadgeCheck, ShieldAlert, ShieldX, MapPin, Palette, Ruler, Hammer, Layers, Gift, PlayCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { isPassportCode } from '@/lib/passport-core';
import { getPassportByCode, isPassportAuthentic } from '@/lib/passport';
import { checkRateLimit } from '@/lib/rate-limit';
import { parseVideoUrl, videoEmbedUrl } from '@/lib/craft';

export const dynamic = 'force-dynamic';

// Passport pages are for the owner of the piece: keep them out of search results
export const metadata: Metadata = {
  title: 'Kala Passport — Verified Handmade Piece',
  robots: { index: false, follow: false },
};

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="max-w-3xl mx-auto px-4 py-10 sm:py-14">{children}</div>;
}

function NotFoundCard({ title, body }: { title: string; body: string }) {
  return (
    <Shell>
      <div className="glass-card rounded-2xl p-8 text-center">
        <ShieldX className="h-12 w-12 mx-auto text-destructive mb-4" />
        <h1 className="text-2xl font-headline font-bold mb-2">{title}</h1>
        <p className="text-muted-foreground mb-6">{body}</p>
        <Button asChild variant="outline"><Link href="/verify">Try another code</Link></Button>
      </div>
    </Shell>
  );
}

export default async function VerifyPassportPage({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = decodeURIComponent(raw || '').toUpperCase();

  const h = await headers();
  const ip = (h.get('x-forwarded-for') || '').split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
  const rl = await checkRateLimit(`verify:${ip}`, 60, 600);
  if (!rl.success) return <NotFoundCard title="Too many lookups" body="Please wait a few minutes and try again." />;

  if (!isPassportCode(code)) {
    return <NotFoundCard title="Not a valid code" body="Kala Passport codes look like KC-7Q2M-X9TB-4HRA. Please check the card and try again." />;
  }
  const p = await getPassportByCode(code);
  if (!p) {
    return <NotFoundCard title="Passport not found" body="We couldn't find this code. If you were told this piece is from कलाConnect, please contact us — it may not be genuine." />;
  }
  const authentic = isPassportAuthentic(p);
  const revoked = p.status !== 'valid';
  const video = parseVideoUrl(p.makingVideoUrl);
  const embed = videoEmbedUrl(video);
  const issued = new Date(p.issuedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const craftRows = [
    { icon: Palette, label: 'Art form / tradition', value: p.craft?.heritage },
    { icon: Hammer, label: 'Technique', value: p.craft?.technique },
    { icon: Layers, label: 'Materials', value: p.craft?.materials },
    { icon: Ruler, label: 'Size', value: p.craft?.dimensions },
    { icon: MapPin, label: 'Made in', value: p.craft?.origin },
  ].filter((r) => r.value);

  return (
    <Shell>
      {!authentic ? (
        <div role="alert" className="mb-6 rounded-xl border border-destructive/40 bg-destructive/10 p-4 flex gap-3">
          <ShieldX className="h-6 w-6 text-destructive shrink-0" />
          <p className="text-sm"><strong>Warning:</strong> this passport&apos;s security signature doesn&apos;t match. Please contact कलाConnect before trusting it.</p>
        </div>
      ) : revoked ? (
        <div role="alert" className="mb-6 rounded-xl border border-haldi/50 bg-haldi/10 p-4 flex gap-3">
          <ShieldAlert className="h-6 w-6 text-haldi shrink-0" />
          <p className="text-sm"><strong>This passport is no longer active</strong>{p.revokedReason ? ` (${p.revokedReason.toLowerCase()})` : ''}. The piece was not delivered through कलाConnect.</p>
        </div>
      ) : (
        <div className="mb-6 rounded-xl border border-green-600/30 bg-green-600/10 p-4 flex gap-3 items-center">
          <BadgeCheck className="h-7 w-7 text-green-600 shrink-0" />
          <div>
            <p className="font-semibold">Genuine handmade piece</p>
            <p className="text-sm text-muted-foreground">Verified by कलाConnect · issued {issued}</p>
          </div>
        </div>
      )}

      <article className="glass-card rounded-2xl overflow-hidden">
        <div className="grid sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="relative aspect-square bg-muted">
            {p.image ? (
              <Image src={p.image} alt={p.productName} fill className="object-cover" sizes="(max-width: 640px) 100vw, 40vw" unoptimized={!p.image.startsWith('/')} />
            ) : null}
          </div>
          <div className="p-6 space-y-4">
            <p className="text-xs uppercase tracking-[0.2em] text-primary font-semibold">Kala Passport</p>
            <h1 className="text-2xl font-headline font-bold leading-tight">{p.productName}</h1>
            <p className="text-muted-foreground">
              Handmade by <span className="font-semibold text-foreground">{p.artisanName}</span>
              {p.isCommission && <span> · made to order</span>}
            </p>
            <dl className="space-y-2">
              {craftRows.map(({ icon: Icon, label, value }) => (
                <div key={label} className="flex gap-3 text-sm">
                  <Icon className="h-4 w-4 mt-0.5 text-primary shrink-0" aria-hidden />
                  <dt className="sr-only">{label}</dt>
                  <dd><span className="text-muted-foreground">{label}: </span>{value}</dd>
                </div>
              ))}
            </dl>
            <div className="rounded-lg bg-muted/60 px-3 py-2 font-mono text-sm tracking-wider" aria-label="Passport code">{p.code}</div>
            {p.quantity > 1 && <p className="text-xs text-muted-foreground">Piece {p.unit} of {p.quantity} in this order.</p>}
            {p.gift?.isGift && (
              <p className="text-sm flex gap-2 items-center text-muted-foreground"><Gift className="h-4 w-4 text-primary" /> This piece was sent as a gift.</p>
            )}
          </div>
        </div>
      </article>

      {(embed || video || p.processPhotos.length > 0) && (
        <section className="mt-8">
          <h2 className="text-xl font-headline font-bold mb-4">How it was made</h2>
          {embed ? (
            <div className="relative aspect-video rounded-xl overflow-hidden border mb-4">
              <iframe
                src={embed}
                title={`Making of ${p.productName}`}
                className="absolute inset-0 h-full w-full"
                loading="lazy"
                allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                referrerPolicy="strict-origin-when-cross-origin"
                sandbox="allow-scripts allow-same-origin allow-presentation"
                allowFullScreen
              />
            </div>
          ) : video ? (
            <Button asChild variant="outline" className="mb-4">
              <a href={video.url} target="_blank" rel="noopener noreferrer nofollow"><PlayCircle className="h-4 w-4 mr-2" /> Watch the making-of video</a>
            </Button>
          ) : null}
          {p.processPhotos.length > 0 && (
            <div className="grid grid-cols-3 gap-3">
              {p.processPhotos.map((src, i) => (
                <div key={src} className="relative aspect-square rounded-lg overflow-hidden border">
                  <Image src={src} alt={`Making of ${p.productName}, step ${i + 1}`} fill className="object-cover" sizes="(max-width: 640px) 33vw, 240px" />
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="mt-10 text-center space-y-3">
        <p className="text-sm text-muted-foreground">Want something like this, made just for you?</p>
        <div className="flex flex-wrap gap-3 justify-center">
          {p.productId && <Button asChild><Link href={`/product/${p.productId}`}>See the original listing</Link></Button>}
          <Button asChild variant="outline"><Link href="/explore">Explore more handmade art</Link></Button>
        </div>
      </section>
    </Shell>
  );
}
