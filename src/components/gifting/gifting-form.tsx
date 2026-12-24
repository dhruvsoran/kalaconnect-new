'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { GIFT_OCCASIONS, GIFTING_LIMITS } from '@/lib/gifting';

export function GiftingForm() {
  const startedAt = useRef<number>(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneRef, setDoneRef] = useState<string | null>(null);

  useEffect(() => { startedAt.current = Date.now(); }, []);

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSending(true);
    const data = Object.fromEntries(new FormData(e.currentTarget).entries());
    try {
      const res = await fetch('/api/gifting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, startedAt: startedAt.current }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) throw new Error(json.error || 'Could not send. Please try again.');
      setDoneRef(json.ref || 'received');
    } catch (err: any) {
      setError(err?.message || 'Could not send. Please try again.');
    } finally {
      setSending(false);
    }
  };

  if (doneRef) {
    return (
      <div className="glass-card rounded-2xl p-8 text-center space-y-3" role="status">
        <CheckCircle2 className="h-12 w-12 text-green-600 mx-auto" />
        <h3 className="text-xl font-headline font-bold">Thank you — we&apos;ve got your enquiry</h3>
        <p className="text-muted-foreground">Our team will contact you within 1–2 working days with artisans, samples and prices.{doneRef !== 'received' && <> Your reference is <span className="font-mono">{doneRef}</span>.</>}</p>
      </div>
    );
  }

  const field = 'grid gap-1.5';
  const label = 'text-sm font-medium';
  return (
    <form onSubmit={onSubmit} className="relative glass-card rounded-2xl p-6 sm:p-8 grid gap-4">
      {/* Honeypot: hidden from people and screen readers; bots fill it */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="gf-website">Website</label>
        <input id="gf-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <div className={field}><label htmlFor="gf-name" className={label}>Your name</label><Input id="gf-name" name="name" required minLength={2} maxLength={100} autoComplete="name" /></div>
        <div className={field}><label htmlFor="gf-company" className={label}>Company / family <span className="text-muted-foreground font-normal">(optional)</span></label><Input id="gf-company" name="company" maxLength={120} autoComplete="organization" /></div>
        <div className={field}><label htmlFor="gf-email" className={label}>Email</label><Input id="gf-email" name="email" type="email" required maxLength={254} autoComplete="email" /></div>
        <div className={field}><label htmlFor="gf-phone" className={label}>Mobile <span className="text-muted-foreground font-normal">(optional)</span></label><Input id="gf-phone" name="phone" type="tel" inputMode="tel" maxLength={16} autoComplete="tel" placeholder="98765 43210" /></div>
        <div className={field}>
          <label htmlFor="gf-occasion" className={label}>Occasion</label>
          <select id="gf-occasion" name="occasion" required defaultValue="" className="h-10 rounded-md border border-input bg-background px-3 text-sm">
            <option value="" disabled>Choose…</option>
            {GIFT_OCCASIONS.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </div>
        <div className={field}><label htmlFor="gf-city" className={label}>Delivery city <span className="text-muted-foreground font-normal">(optional)</span></label><Input id="gf-city" name="city" maxLength={80} autoComplete="address-level2" /></div>
        <div className={field}><label htmlFor="gf-qty" className={label}>How many gifts?</label><Input id="gf-qty" name="quantity" type="number" inputMode="numeric" required min={GIFTING_LIMITS.minQty} max={GIFTING_LIMITS.maxQty} placeholder={`${GIFTING_LIMITS.minQty} or more`} /></div>
        <div className={field}><label htmlFor="gf-budget" className={label}>Budget per gift (₹)</label><Input id="gf-budget" name="budgetPerPiece" type="number" inputMode="numeric" required min={GIFTING_LIMITS.minBudget} max={GIFTING_LIMITS.maxBudget} step={50} placeholder="e.g. 1500" /></div>
        <div className={`${field} sm:col-span-2`}><label htmlFor="gf-date" className={label}>Needed by <span className="text-muted-foreground font-normal">(optional)</span></label><Input id="gf-date" name="neededBy" type="date" /></div>
      </div>
      <div className={field}><label htmlFor="gf-msg" className={label}>Anything else? <span className="text-muted-foreground font-normal">(optional)</span></label><Textarea id="gf-msg" name="message" maxLength={2000} rows={4} placeholder="Art forms you like, logo or name on the card, packaging, multiple delivery addresses…" /></div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" size="lg" disabled={sending}>{sending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Get a gifting quote</Button>
      <p className="text-xs text-muted-foreground">We use these details only to reply to your enquiry. See our <a href="/privacy" className="underline">privacy policy</a>.</p>
    </form>
  );
}
