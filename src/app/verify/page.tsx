import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { normalizePassportCode } from '@/lib/passport-core';

export const metadata: Metadata = {
  title: 'Verify a Handmade Piece — Kala Passport',
  description: 'Every piece sold on कलाConnect comes with a Kala Passport. Scan the QR code or enter the code from the card to see who made it, where and how.',
  alternates: { canonical: 'https://www.kalaconnect.me/verify' },
};

export default async function VerifyIndex({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  const normalized = code ? normalizePassportCode(code) : null;
  if (normalized) redirect(`/verify/${normalized}`);
  const invalid = !!code && !normalized;

  return (
    <div className="max-w-xl mx-auto px-4 py-16">
      <div className="text-center mb-8">
        <div className="mx-auto mb-4 h-14 w-14 rounded-full bg-primary/10 text-primary flex items-center justify-center">
          <ShieldCheck className="h-7 w-7" />
        </div>
        <h1 className="text-3xl font-headline font-bold mb-3">Verify a handmade piece</h1>
        <p className="text-muted-foreground">
          Every piece sold on कलाConnect comes with a <strong>Kala Passport</strong> card. Scan its QR code, or type the code printed on it.
        </p>
      </div>
      <form method="get" action="/verify" className="glass-card rounded-2xl p-6 space-y-3">
        <label htmlFor="code" className="text-sm font-medium">Passport code</label>
        <Input id="code" name="code" placeholder="KC-XXXX-XXXX-XXXX" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={24} required aria-invalid={invalid} aria-describedby={invalid ? 'code-error' : undefined} className="font-mono tracking-wider text-lg" defaultValue={code || ''} />
        {invalid && <p id="code-error" className="text-sm text-destructive">That doesn&apos;t look like a passport code. It has 12 letters and numbers after “KC”.</p>}
        <Button type="submit" className="w-full">Verify</Button>
      </form>
      <p className="text-xs text-muted-foreground text-center mt-6">
        A Kala Passport shows the artisan, the craft and how the piece was made. It never shows the buyer&apos;s details.
      </p>
    </div>
  );
}
