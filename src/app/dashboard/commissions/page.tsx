'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Brush, Loader2, Send, ImagePlus, X, CheckCircle2, BadgeCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/auth';
import { compressImage } from '@/lib/image-compress';
import { COMMISSION_LIMITS as L, nextCommissionStatus, type CommissionActor, type CommissionStatus } from '@/lib/commission-rules';

type Update = { by: string; name: string; text: string; photo: string; kind: string; at: string };
type Commission = {
  id: string; code: string; viewer: CommissionActor; status: CommissionStatus; statusLabel: string;
  title: string; brief: string; size: string; occasion: string; budget: number | null; neededBy: string | null;
  productId: string; productName: string; productImage: string; buyerName: string; artisanName: string;
  referencePhotos: string[]; quote: { price: number; days: number; note: string; at: string } | null; quoteVersion: number;
  orderId: string; orderRef: string; updates: Update[]; createdAt: string; updatedAt: string;
};

const STATUS_STYLE: Record<CommissionStatus, string> = {
  Requested: 'bg-haldi/15 text-foreground border-haldi/40',
  Quoted: 'bg-neel/10 text-neel border-neel/30',
  InProgress: 'bg-primary/10 text-primary border-primary/30',
  Ready: 'bg-green-600/10 text-green-700 dark:text-green-400 border-green-600/30',
  Completed: 'bg-green-600/15 text-green-700 dark:text-green-400 border-green-600/40',
  Declined: 'bg-muted text-muted-foreground',
  Cancelled: 'bg-muted text-muted-foreground',
};

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

function authHeaders(): Record<string, string> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function CommissionsPage() {
  const { user } = useUser();
  const { toast } = useToast();
  const [items, setItems] = useState<Commission[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/commissions', { headers: authHeaders(), cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load requests.');
      setItems(json.data || []);
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Could not load', description: e?.message });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (!user?.role) return;
    setLoading(true);
    setOpenId(null);
    load();
  }, [user?.role, load]);

  const replace = (c: Commission) => setItems((list) => list.map((x) => (x.id === c.id ? c : x)));
  const isArtisan = user?.role === 'artisan';

  return (
    <div className="grid flex-1 auto-rows-max gap-4">
      <div>
        <h1 className="text-lg font-semibold md:text-2xl font-headline flex items-center gap-2"><Brush /> {isArtisan ? 'Custom order requests' : 'My custom orders'}</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {isArtisan
            ? 'Buyers ask for pieces made just for them. Reply with a price and time, share progress photos, then ship it like any order.'
            : 'Pieces made just for you. The artisan quotes a price, you accept, and you pay on delivery.'}
        </p>
      </div>

      {loading ? (
        <><Skeleton className="h-28 w-full" /><Skeleton className="h-28 w-full" /></>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center space-y-3">
            <Brush className="h-12 w-12 mx-auto text-muted-foreground opacity-20" />
            <p className="text-muted-foreground">{isArtisan ? 'No custom requests yet. They appear here when a buyer clicks “Request a custom piece” on one of your products.' : 'You haven’t requested a custom piece yet.'}</p>
            {!isArtisan && <Button asChild><Link href="/explore">Find an artisan</Link></Button>}
          </CardContent>
        </Card>
      ) : (
        items.map((c) => (
          <Card key={c.id} className={openId === c.id ? 'ring-2 ring-primary/40' : ''}>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <CardTitle className="text-base md:text-lg font-headline">{c.title}</CardTitle>
                <CardDescription>
                  {c.viewer === 'artisan' ? `From ${c.buyerName}` : c.viewer === 'buyer' ? `With ${c.artisanName}` : `${c.buyerName} → ${c.artisanName}`}
                  {' · '}{c.code}{' · '}{new Date(c.updatedAt).toLocaleDateString()}
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                {c.quote && <span className="text-sm font-semibold">{inr(c.quote.price)}</span>}
                <Badge variant="outline" className={STATUS_STYLE[c.status]}>{c.statusLabel}</Badge>
                <Button size="sm" variant={openId === c.id ? 'secondary' : 'outline'} onClick={() => setOpenId(openId === c.id ? null : c.id)}>
                  {openId === c.id ? 'Close' : 'Open'}
                </Button>
              </div>
            </CardHeader>
            {openId === c.id && <CardContent><CommissionDetail c={c} onChange={replace} /></CardContent>}
          </Card>
        ))
      )}
    </div>
  );
}

function CommissionDetail({ c, onChange }: { c: Commission; onChange: (c: Commission) => void }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const can = (action: string) => nextCommissionStatus(c.status, action, c.viewer) !== null;

  const act = async (body: Record<string, unknown>, ok?: string) => {
    setBusy(String(body.action));
    try {
      const res = await fetch(`/api/commissions/${c.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) throw new Error(json.error || 'Something went wrong.');
      onChange(json.data);
      if (ok) toast({ title: ok });
      return true;
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Not done', description: e?.message });
      return false;
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="space-y-4">
        <div className="rounded-xl bg-muted/50 p-4 space-y-2 text-sm">
          <p className="whitespace-pre-line">{c.brief}</p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 pt-2 text-muted-foreground">
            {c.size && (<><dt>Size</dt><dd className="text-foreground">{c.size}</dd></>)}
            {c.occasion && (<><dt>Occasion</dt><dd className="text-foreground">{c.occasion}</dd></>)}
            {c.budget ? (<><dt>Budget</dt><dd className="text-foreground">{inr(c.budget)}</dd></>) : null}
            {c.neededBy && (<><dt>Needed by</dt><dd className="text-foreground">{new Date(c.neededBy).toLocaleDateString()}</dd></>)}
            {c.productId && (<><dt>Inspired by</dt><dd><Link className="text-primary hover:underline" href={`/product/${c.productId}`}>{c.productName}</Link></dd></>)}
          </dl>
          {c.referencePhotos.length > 0 && (
            <div className="flex gap-2 pt-2">
              {c.referencePhotos.map((src, i) => (
                <a key={src} href={src} target="_blank" rel="noopener noreferrer" className="block h-20 w-20 rounded-md overflow-hidden border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={`Reference ${i + 1}`} className="h-full w-full object-cover" loading="lazy" />
                </a>
              ))}
            </div>
          )}
        </div>

        {c.quote && (
          <div className="rounded-xl border p-4 text-sm space-y-1">
            <p className="font-semibold">Quote: {inr(c.quote.price)} · about {c.quote.days} day{c.quote.days === 1 ? '' : 's'}</p>
            {c.quote.note && <p className="text-muted-foreground whitespace-pre-line">{c.quote.note}</p>}
            <p className="text-xs text-muted-foreground">Payment: Cash on Delivery</p>
          </div>
        )}

        {c.orderRef && (
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline"><Link href="/dashboard/orders">Order {c.orderId}</Link></Button>
            <Button asChild size="sm" variant="outline"><Link href={`/orders/${c.orderRef}/passport`}><BadgeCheck className="h-4 w-4 mr-1" /> Kala Passport</Link></Button>
          </div>
        )}

        {can('quote') && <QuoteForm busy={busy === 'quote'} current={c.quote} onSubmit={(v) => act({ action: 'quote', ...v }, 'Quote sent')} />}
        {can('accept') && c.quote && <AcceptForm busy={busy === 'accept'} price={c.quote.price} onSubmit={(shipping) => act({ action: 'accept', quoteVersion: c.quoteVersion, shipping }, 'Order placed — the artisan will start work')} />}
        {can('ready') && <ReadyForm busy={busy === 'ready'} onSubmit={(v) => act({ action: 'ready', ...v }, 'Marked as ready')} />}

        <div className="flex flex-wrap gap-2">
          {can('decline') && (
            <Button size="sm" variant="ghost" className="text-destructive" disabled={!!busy} onClick={() => {
              const reason = window.prompt('Optional: tell the buyer why (they will see this).') ?? null;
              if (reason !== null) act({ action: 'decline', text: reason }, 'Request declined');
            }}>Decline request</Button>
          )}
          {can('cancel') && (
            <Button size="sm" variant="ghost" className="text-destructive" disabled={!!busy} onClick={() => { if (window.confirm('Cancel this request?')) act({ action: 'cancel' }, 'Request cancelled'); }}>
              Cancel request
            </Button>
          )}
        </div>
      </div>

      <Thread c={c} canMessage={can('message')} busy={busy === 'message'} onSend={(text, photo) => act({ action: 'message', text, photo })} />
    </div>
  );
}

function QuoteForm({ busy, current, onSubmit }: { busy: boolean; current: Commission['quote']; onSubmit: (v: { price: number; days: number; note: string }) => Promise<boolean> }) {
  const [price, setPrice] = useState(current ? String(current.price) : '');
  const [days, setDays] = useState(current ? String(current.days) : '');
  const [note, setNote] = useState(current?.note || '');
  return (
    <form className="rounded-xl border p-4 grid gap-3" onSubmit={(e) => { e.preventDefault(); onSubmit({ price: Number(price), days: Number(days), note }); }}>
      <p className="font-medium text-sm">{current ? 'Update your quote' : 'Send a quote'}</p>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-1"><label htmlFor="q-price" className="text-xs text-muted-foreground">Price (₹)</label>
          <Input id="q-price" type="number" inputMode="numeric" required min={L.minPrice} max={L.maxPrice} value={price} onChange={(e) => setPrice(e.target.value)} /></div>
        <div className="grid gap-1"><label htmlFor="q-days" className="text-xs text-muted-foreground">Days needed</label>
          <Input id="q-days" type="number" inputMode="numeric" required min={L.minDays} max={L.maxDays} value={days} onChange={(e) => setDays(e.target.value)} /></div>
      </div>
      <Textarea aria-label="Note for the buyer" maxLength={L.quoteNoteMax} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What's included, colours, anything you need from the buyer…" />
      <Button type="submit" size="sm" disabled={busy}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}{current ? 'Update quote' : 'Send quote'}</Button>
    </form>
  );
}

function AcceptForm({ busy, price, onSubmit }: { busy: boolean; price: number; onSubmit: (s: { name: string; address: string; city: string; pincode: string }) => Promise<boolean> }) {
  const [s, setS] = useState({ name: '', address: '', city: '', pincode: '' });
  const set = (k: keyof typeof s) => (e: React.ChangeEvent<HTMLInputElement>) => setS((v) => ({ ...v, [k]: e.target.value }));
  return (
    <form className="rounded-xl border border-primary/30 bg-primary/5 p-4 grid gap-3" onSubmit={(e) => { e.preventDefault(); onSubmit(s); }}>
      <p className="font-medium text-sm">Accept the quote of {inr(price)} and place the order</p>
      <Input aria-label="Full name" required maxLength={100} placeholder="Full name" value={s.name} onChange={set('name')} />
      <Input aria-label="Address" required maxLength={300} placeholder="Address" value={s.address} onChange={set('address')} />
      <div className="grid grid-cols-2 gap-3">
        <Input aria-label="City" required maxLength={100} placeholder="City" value={s.city} onChange={set('city')} />
        <Input aria-label="Pincode" required inputMode="numeric" pattern="\d{6}" maxLength={6} placeholder="Pincode" value={s.pincode} onChange={set('pincode')} />
      </div>
      <p className="text-xs text-muted-foreground">Cash on Delivery. You&apos;ll get a Kala Passport with the piece.</p>
      <Button type="submit" size="sm" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}Accept &amp; order</Button>
    </form>
  );
}

function usePhoto() {
  const { toast } = useToast();
  const [photo, setPhoto] = useState<string | null>(null);
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try { setPhoto(await compressImage(f, { maxSize: 1000, quality: 0.78 })); }
    catch (err: any) { toast({ variant: 'destructive', title: 'Image error', description: err?.message }); }
  };
  return { photo, setPhoto, pick };
}

function ReadyForm({ busy, onSubmit }: { busy: boolean; onSubmit: (v: { text: string; photo?: string }) => Promise<boolean> }) {
  const [text, setText] = useState('');
  const { photo, setPhoto, pick } = usePhoto();
  return (
    <form className="rounded-xl border p-4 grid gap-3" onSubmit={async (e) => { e.preventDefault(); if (await onSubmit({ text, photo: photo || undefined })) { setText(''); setPhoto(null); } }}>
      <p className="font-medium text-sm">Finished? Show the buyer the final piece</p>
      <Textarea aria-label="Message" maxLength={L.messageMax} rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="It's ready! Shipping tomorrow." />
      <PhotoPicker photo={photo} onPick={pick} onClear={() => setPhoto(null)} />
      <Button type="submit" size="sm" disabled={busy}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Mark as ready</Button>
    </form>
  );
}

function PhotoPicker({ photo, onPick, onClear }: { photo: string | null; onPick: (e: React.ChangeEvent<HTMLInputElement>) => void; onClear: () => void }) {
  return photo ? (
    <div className="relative h-20 w-20 rounded-md overflow-hidden border">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo} alt="Selected photo" className="h-full w-full object-cover" />
      <button type="button" onClick={onClear} className="absolute top-0.5 right-0.5 rounded-full bg-background/90 p-0.5" aria-label="Remove photo"><X className="h-3 w-3" /></button>
    </div>
  ) : (
    <label className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground cursor-pointer hover:text-foreground">
      <ImagePlus className="h-4 w-4" /> Add photo
      <input type="file" accept="image/*" className="sr-only" onChange={onPick} />
    </label>
  );
}

function Thread({ c, canMessage, busy, onSend }: { c: Commission; canMessage: boolean; busy: boolean; onSend: (text: string, photo?: string) => Promise<boolean> }) {
  const [text, setText] = useState('');
  const { photo, setPhoto, pick } = usePhoto();
  return (
    <div className="flex flex-col rounded-xl border">
      <p className="px-4 py-2 border-b text-sm font-medium">Updates &amp; messages</p>
      <ol className="flex-1 max-h-[420px] overflow-y-auto p-4 space-y-3" aria-live="polite">
        {c.updates.map((u, i) => {
          const mine = u.by === c.viewer;
          const system = u.by === 'system' || u.kind === 'status' || u.kind === 'quote';
          return (
            <li key={i} className={system ? 'text-center' : mine ? 'flex justify-end' : 'flex'}>
              {system ? (
                <p className="inline-block rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground whitespace-pre-line">
                  {u.text} · {new Date(u.at).toLocaleDateString()}
                </p>
              ) : (
                <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${mine ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
                  <p className={`text-[11px] mb-0.5 ${mine ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>{u.name} · {new Date(u.at).toLocaleString()}</p>
                  {u.text && <p className="whitespace-pre-line break-words">{u.text}</p>}
                </div>
              )}
              {u.photo && (
                <a href={u.photo} target="_blank" rel="noopener noreferrer" className={`block mt-1 h-32 w-32 rounded-lg overflow-hidden border ${system ? 'mx-auto' : ''}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u.photo} alt={`Photo from ${u.name}`} className="h-full w-full object-cover" loading="lazy" />
                </a>
              )}
            </li>
          );
        })}
      </ol>
      {canMessage ? (
        <form className="border-t p-3 grid gap-2" onSubmit={async (e) => { e.preventDefault(); if (await onSend(text, photo || undefined)) { setText(''); setPhoto(null); } }}>
          <Textarea aria-label="Write a message" rows={2} maxLength={L.messageMax} value={text} onChange={(e) => setText(e.target.value)} placeholder={c.viewer === 'artisan' ? 'Share progress or ask a question…' : 'Ask a question or share an idea…'} />
          <div className="flex items-center justify-between gap-2">
            <PhotoPicker photo={photo} onPick={pick} onClear={() => setPhoto(null)} />
            <Button type="submit" size="sm" disabled={busy || (!text.trim() && !photo)}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4 mr-1" />} Send</Button>
          </div>
        </form>
      ) : (
        <p className="border-t p-3 text-xs text-muted-foreground text-center">This request is closed.</p>
      )}
    </div>
  );
}
