import type { Metadata } from 'next';
import Link from 'next/link';
import { BadgeCheck, Gift, Building2, Heart, Sparkles, PackageCheck, Palette, MessageSquareQuote } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FAQSchema } from '@/components/seo/FAQSchema';
import { BreadcrumbSchema } from '@/components/seo/BreadcrumbSchema';
import { GiftingForm } from '@/components/gifting/gifting-form';

const URL = 'https://www.kalaconnect.me/gifting';

export const metadata: Metadata = {
  title: 'Corporate & Wedding Gifting — Handmade Indian Art',
  description: 'Bulk handmade gifts for Diwali, weddings and corporate events, made by Indian artisans. Every gift comes with a Kala Passport card proving who made it. Orders from 10 pieces.',
  alternates: { canonical: URL },
  openGraph: {
    title: 'Handmade gifts with a story · कलाConnect Gifting',
    description: 'Diwali, wedding and corporate gifts handmade by Indian artisans, each with a verifiable Kala Passport.',
    url: URL,
    type: 'website',
  },
};

const occasions = [
  { icon: Sparkles, title: 'Diwali & festive', body: 'Madhubani, Warli and Pichwai pieces, diyas and décor that people actually keep — instead of another dry-fruit box.' },
  { icon: Heart, title: 'Weddings', body: 'Return gifts and family gifts from the couple’s home state, with your names and a message on every card.' },
  { icon: Building2, title: 'Corporate', body: 'Client and employee gifts with your logo on the card, delivered to one address or many.' },
];

const reasons = [
  { icon: BadgeCheck, title: 'Proof it’s handmade', body: 'Each gift has a Kala Passport card. Scan the QR code to see the artisan, the craft and making-of photos.' },
  { icon: MessageSquareQuote, title: 'Your message on every card', body: 'A personal note, your names or your company logo, printed on the passport card. No prices in the parcel.' },
  { icon: Palette, title: 'Choose the art form', body: 'Mix pieces from different states and budgets. We match your brief to artisans who can make the quantity in time.' },
  { icon: PackageCheck, title: 'One point of contact', body: 'We coordinate with the artisans and delivery, so you don’t have to chase ten people.' },
];

const faqs = [
  { question: 'What is the minimum order for bulk gifting?', answer: 'Bulk gifting starts at 10 pieces. For fewer, you can order directly from any product page and tick “This is a gift” at checkout.' },
  { question: 'How long does a bulk order take?', answer: 'Ready pieces can ship within a week. Made-to-order gifts usually take 2–6 weeks depending on the craft and quantity, so please enquire early for Diwali and wedding season.' },
  { question: 'What is a Kala Passport?', answer: 'A card with a QR code that comes with every piece. Scanning it opens a page on kalaconnect.me showing who made the piece, the art form, materials and how it was made. It never shows the buyer’s details or the price.' },
  { question: 'Can you add our logo or a personal message?', answer: 'Yes. Your message, names or logo can be printed on the passport card included with each gift.' },
  { question: 'How do I pay for a bulk order?', answer: 'Our team shares a written quote. Payment terms for bulk orders are agreed in the quote.' },
];

export default function GiftingPage() {
  return (
    <div>
      <FAQSchema items={faqs} />
      <BreadcrumbSchema items={[{ name: 'Home', url: 'https://www.kalaconnect.me' }, { name: 'Gifting', url: URL }]} />

      <section className="max-w-5xl mx-auto px-4 pt-14 pb-10 text-center">
        <p className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-3 py-1 text-xs font-medium text-primary mb-5"><Gift className="h-3.5 w-3.5" /> Bulk gifting · from 10 pieces</p>
        <h1 className="text-4xl sm:text-5xl font-headline font-bold leading-tight mb-4">Gifts with a story,<br className="hidden sm:block" /> handmade in India</h1>
        <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-8">
          For Diwali, weddings and your clients: real handmade art from Indian artisans. Every gift carries a <strong>Kala Passport</strong>, so the person receiving it knows exactly who made it.
        </p>
        <div className="flex flex-wrap gap-3 justify-center">
          <Button asChild size="lg"><a href="#enquire">Get a gifting quote</a></Button>
          <Button asChild size="lg" variant="outline"><Link href="/explore">Browse pieces</Link></Button>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-4 py-8 grid gap-4 sm:grid-cols-3" aria-label="Occasions">
        {occasions.map(({ icon: Icon, title, body }) => (
          <div key={title} className="glass-card rounded-2xl p-6">
            <Icon className="h-6 w-6 text-primary mb-3" />
            <h2 className="font-headline font-bold text-lg mb-1">{title}</h2>
            <p className="text-sm text-muted-foreground">{body}</p>
          </div>
        ))}
      </section>

      <section className="max-w-5xl mx-auto px-4 py-12">
        <h2 className="text-2xl sm:text-3xl font-headline font-bold text-center mb-8">Why gift with कलाConnect</h2>
        <div className="grid gap-6 sm:grid-cols-2">
          {reasons.map(({ icon: Icon, title, body }) => (
            <div key={title} className="flex gap-4">
              <div className="h-11 w-11 shrink-0 rounded-xl bg-primary/10 text-primary flex items-center justify-center"><Icon className="h-5 w-5" /></div>
              <div><h3 className="font-semibold mb-1">{title}</h3><p className="text-sm text-muted-foreground">{body}</p></div>
            </div>
          ))}
        </div>
      </section>

      <section id="enquire" className="max-w-3xl mx-auto px-4 py-12 scroll-mt-24">
        <h2 className="text-2xl sm:text-3xl font-headline font-bold text-center mb-2">Tell us what you need</h2>
        <p className="text-center text-muted-foreground mb-8">We reply within 1–2 working days with artisans, samples and a quote.</p>
        <GiftingForm />
      </section>

      <section className="max-w-3xl mx-auto px-4 py-12">
        <h2 className="text-2xl font-headline font-bold mb-6">Questions</h2>
        <div className="space-y-3">
          {faqs.map((f) => (
            <details key={f.question} className="glass-card rounded-xl p-4 group">
              <summary className="font-medium cursor-pointer list-none flex justify-between gap-4">{f.question}<span className="text-primary group-open:rotate-45 transition-transform" aria-hidden>+</span></summary>
              <p className="text-sm text-muted-foreground mt-3">{f.answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
