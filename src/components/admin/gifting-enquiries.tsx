'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { ENQUIRY_STATUSES, type EnquiryStatus } from '@/lib/gifting';

type Enquiry = {
  id: string; ref: string; name: string; company: string; email: string; phone: string; occasion: string;
  quantity: number; budgetPerPiece: number; neededBy: string; city: string; message: string; status: EnquiryStatus; createdAt: string;
};

function headers(): Record<string, string> {
  const t = localStorage.getItem('token');
  return t ? { Authorization: `Bearer ${t}` } : {};
}

export function GiftingEnquiries() {
  const { toast } = useToast();
  const [items, setItems] = useState<Enquiry[] | null>(null);

  useEffect(() => {
    fetch('/api/gifting', { headers: headers(), cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => setItems(j.data || []))
      .catch(() => setItems([]));
  }, []);

  const setStatus = async (id: string, status: EnquiryStatus) => {
    const prev = items;
    setItems((list) => (list || []).map((e) => (e.id === id ? { ...e, status } : e)));
    const res = await fetch(`/api/gifting/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', ...headers() }, body: JSON.stringify({ status }) });
    if (!res.ok) { setItems(prev); toast({ variant: 'destructive', title: 'Could not update status' }); }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Bulk gifting enquiries</CardTitle>
        <CardDescription>From the /gifting page. Reply by email or phone, then track the status here.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {items === null ? <p className="text-sm text-muted-foreground">Loading…</p> : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No enquiries yet.</p>
        ) : items.map((e) => (
          <div key={e.id} className="rounded-xl border p-4 grid gap-2 sm:grid-cols-[1fr_auto]">
            <div className="space-y-1 text-sm min-w-0">
              <p className="font-semibold">{e.name}{e.company ? ` · ${e.company}` : ''} <span className="font-mono text-xs text-muted-foreground">{e.ref}</span></p>
              <p className="text-muted-foreground">
                <a className="text-primary hover:underline" href={`mailto:${encodeURIComponent(e.email)}`}>{e.email}</a>
                {e.phone && <> · <a className="hover:underline" href={`tel:${e.phone}`}>{e.phone}</a></>}
              </p>
              <p>
                <Badge variant="secondary" className="mr-2">{e.occasion}</Badge>
                {e.quantity} pcs × ₹{e.budgetPerPiece.toLocaleString('en-IN')}
                {e.city && ` · ${e.city}`}{e.neededBy && ` · by ${e.neededBy}`}
              </p>
              {e.message && <p className="text-muted-foreground whitespace-pre-line break-words">{e.message}</p>}
              <p className="text-xs text-muted-foreground">{new Date(e.createdAt).toLocaleString()}</p>
            </div>
            <label className="text-xs text-muted-foreground grid gap-1 h-fit">
              Status
              <select value={e.status} onChange={(ev) => setStatus(e.id, ev.target.value as EnquiryStatus)} className="h-9 rounded-md border bg-background px-2 text-sm text-foreground">
                {ENQUIRY_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
