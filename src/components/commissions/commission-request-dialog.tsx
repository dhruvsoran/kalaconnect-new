'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Brush, Loader2, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/auth';
import { compressImage } from '@/lib/image-compress';
import { COMMISSION_LIMITS as L, OCCASIONS } from '@/lib/commission-rules';

type Props = { productId: string; productName: string; artisanId: string; artisanName: string };

function minDate() {
  const d = new Date(Date.now() + 3 * 24 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

export function CommissionRequestDialog({ productId, productName, artisanId, artisanName }: Props) {
  const { user } = useUser();
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [title, setTitle] = useState('');
  const [brief, setBrief] = useState('');
  const [size, setSize] = useState('');
  const [occasion, setOccasion] = useState('');
  const [budget, setBudget] = useState('');
  const [neededBy, setNeededBy] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);

  if (user && user.id === artisanId) return null; // artisans don't commission themselves

  const onOpenChange = (next: boolean) => {
    if (next && !user) {
      toast({ title: 'Please log in', description: 'Log in to request a custom piece.' });
      router.push(`/login?returnTo=${encodeURIComponent(`/product/${productId}`)}`);
      return;
    }
    if (next && user && (user.role || 'buyer') !== 'buyer') {
      toast({ variant: 'destructive', title: 'Buyer account needed', description: 'Switch to your buyer account from the dashboard to request a custom piece.' });
      return;
    }
    setOpen(next);
  };

  const addPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    try {
      const out = await Promise.all(files.slice(0, 2 - photos.length).map((f) => compressImage(f, { maxSize: 1000, quality: 0.78 })));
      setPhotos((p) => [...p, ...out].slice(0, 2));
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Image error', description: err?.message });
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (brief.trim().length < L.briefMin) {
      toast({ variant: 'destructive', title: 'Add a few more details', description: `Describe what you want in at least ${L.briefMin} characters.` });
      return;
    }
    setSending(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/commissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ productId, title, brief, size, occasion, budget: budget ? Number(budget) : undefined, neededBy: neededBy || undefined, referencePhotos: photos }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) throw new Error(json.error || 'Could not send your request.');
      toast({ title: 'Request sent!', description: `${artisanName} will reply with a price and time. We'll email you.` });
      setOpen(false);
      router.push('/dashboard/commissions');
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Request failed', description: err?.message });
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button size="lg" variant="outline" className="w-full">
          <Brush className="h-5 w-5 mr-2" /> Request a custom piece
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-headline">Commission {artisanName}</DialogTitle>
          <DialogDescription>
            Ask for a piece made just for you, inspired by “{productName}”. The artisan replies with a price and time. You pay only when it&apos;s delivered (Cash on Delivery).
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <div className="grid gap-1.5">
            <label htmlFor="cm-title" className="text-sm font-medium">What would you like?</label>
            <Input id="cm-title" required minLength={3} maxLength={L.titleMax} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Madhubani wedding portrait of the couple" />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="cm-brief" className="text-sm font-medium">Details</label>
            <Textarea id="cm-brief" required minLength={L.briefMin} maxLength={L.briefMax} rows={5} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="Colours, names to include, style, where it will hang…" />
            <p className="text-xs text-muted-foreground text-right">{brief.length}/{L.briefMax}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <label htmlFor="cm-size" className="text-sm font-medium">Size</label>
              <Input id="cm-size" maxLength={L.sizeMax} value={size} onChange={(e) => setSize(e.target.value)} placeholder="e.g. 18 x 24 in" />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="cm-occasion" className="text-sm font-medium">Occasion</label>
              <select id="cm-occasion" value={occasion} onChange={(e) => setOccasion(e.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Choose…</option>
                {OCCASIONS.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="cm-budget" className="text-sm font-medium">Budget (₹)</label>
              <Input id="cm-budget" type="number" inputMode="numeric" min={L.minBudget} max={L.maxBudget} step={100} value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="e.g. 5000" />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="cm-date" className="text-sm font-medium">Needed by</label>
              <Input id="cm-date" type="date" min={minDate()} value={neededBy} onChange={(e) => setNeededBy(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-1.5">
            <p className="text-sm font-medium">Reference photos <span className="text-muted-foreground font-normal">(optional, up to 2)</span></p>
            <div className="flex gap-2">
              {photos.map((src, i) => (
                <div key={i} className="relative h-20 w-20 rounded-md overflow-hidden border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={`Reference ${i + 1}`} className="h-full w-full object-cover" />
                  <button type="button" onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))} className="absolute top-0.5 right-0.5 rounded-full bg-background/90 p-0.5" aria-label={`Remove reference ${i + 1}`}><X className="h-3 w-3" /></button>
                </div>
              ))}
              {photos.length < 2 && (
                <label className="h-20 w-20 rounded-md border-2 border-dashed flex flex-col items-center justify-center text-xs text-muted-foreground cursor-pointer hover:bg-muted">
                  <Upload className="h-4 w-4" /> Add
                  <input type="file" accept="image/*" multiple className="sr-only" onChange={addPhotos} />
                </label>
              )}
            </div>
          </div>
          <DialogFooter className="mt-2">
            <Button type="submit" disabled={sending} className="w-full sm:w-auto">
              {sending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Send request
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
