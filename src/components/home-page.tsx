// Server component: only the hero carousel, featured products and the contact
// form ship JavaScript; every other section is static HTML.
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowRight, Shield, Truck, Heart, Globe, Sparkles, Users, Star, Palette, Eye } from 'lucide-react';
import { HeroCarousel } from '@/components/home-hero-carousel';
import { FeaturedProducts } from '@/components/home-page-featured';
import { HowItWorks } from '@/components/home-page-how-it-works';
import { AIFeatures } from '@/components/home-page-ai-features';
import { BuyersArtisans } from '@/components/home-page-buyers-artisans';
import { AboutMission } from '@/components/home-page-about';
import { CTASection } from '@/components/home-page-cta';
import { ContactSection } from '@/components/home-page-contact';
import type { HomeStats, FeaturedProduct } from '@/lib/home-data';



// Hide the counters until they say something good about the marketplace
const MIN_STAT_TO_SHOW = 10;

export function HomePage({ stats, featured }: { stats: HomeStats; featured: FeaturedProduct[] }) {
  const showStats = Math.max(stats.artisanCount, stats.productCount, stats.buyerCount, stats.orderCount) >= MIN_STAT_TO_SHOW;

  return (
    <main className="overflow-hidden">
      {/* Hero Section */}
      <section className="relative min-h-[80vh] sm:min-h-[90vh] flex items-center justify-center text-center text-white overflow-hidden">
        <HeroCarousel />
        {/* faint jaali lattice over the photo */}
        <div className="jaali pointer-events-none absolute inset-0 -z-[5] opacity-[0.07]" aria-hidden="true" />

        <div className="container mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="max-w-4xl mx-auto">
            <div className="mb-6 hero-rise">
              <Badge variant="secondary" className="glass-hero text-white px-4 py-1.5 text-sm shadow-lg">
                <Sparkles className="h-4 w-4 mr-2 text-amber-400" />
                AI-Powered Artisan Marketplace
              </Badge>
            </div>

            <h1 className="text-3xl sm:text-5xl md:text-7xl lg:text-8xl font-bold font-headline tracking-tight leading-[0.9]">
              <span className="block">Empowering</span>
              <span className="block text-gradient-hero mt-2">Indian Artisans</span>
            </h1>

            <p className="mt-8 max-w-2xl mx-auto text-lg md:text-xl text-neutral-200 leading-relaxed">
              A digital bridge connecting India&apos;s finest artisans directly to art lovers worldwide.
              Every purchase preserves centuries of heritage and supports independent craftspeople.
            </p>
            <p className="mt-4 max-w-2xl mx-auto text-base text-neutral-300 leading-relaxed">
              कलाConnect is an Indian art marketplace featuring authentic Madhubani paintings from Bihar, Warli tribal art from Maharashtra, Tanjore paintings with gold leaf from Tamil Nadu, Pichwai devotional art from Rajasthan, Rajasthani miniature paintings, handwoven textiles including Banarasi silk and Kanchipuram weaves, traditional sculptures, and more — all directly from the artisans who create them.
            </p>

            <div className="mt-10 flex flex-col sm:flex-row justify-center items-center gap-4 hero-rise" style={{ animationDelay: '0.15s' }}>
              <div className="transition-transform duration-200 hover:scale-[1.03] active:scale-[0.97]">
                <Button size="lg" asChild className="btn-shine w-full sm:w-auto text-lg px-8 py-6 bg-primary text-primary-foreground hover:bg-primary/90 shadow-lg shadow-primary/40">
                  <Link href="/explore">
                    Explore Artworks
                    <ArrowRight className="ml-2 h-5 w-5" />
                  </Link>
                </Button>
              </div>
              <div className="transition-transform duration-200 hover:scale-[1.03] active:scale-[0.97]">
                <Button size="lg" variant="outline" asChild className="glass-hero w-full sm:w-auto text-lg px-8 py-6 text-white hover:bg-white/20 hover:text-white">
                  <Link href="/register?role=artisan">Start Selling</Link>
                </Button>
              </div>
            </div>

            <div className="mt-12 flex flex-wrap justify-center gap-6 md:gap-8 text-sm text-neutral-300">
              {[
                { icon: <Shield className="h-4 w-4" />, text: 'Cash on Delivery' },
                { icon: <Truck className="h-4 w-4" />, text: 'Pan-India Delivery' },
                { icon: <Heart className="h-4 w-4" />, text: '100% Handmade' },
                { icon: <Globe className="h-4 w-4" />, text: 'Global Reach' },
              ].map((item, i) => (
                <div key={i} className="glass-hero flex items-center gap-2 rounded-full px-3 py-1.5">
                  <span className="text-haldi">{item.icon}</span>
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="absolute bottom-8 left-1/2 hidden -translate-x-1/2 sm:block" aria-hidden="true">
          <div className="w-6 h-10 rounded-full border-2 border-white/40 flex justify-center pt-2">
            <div className="w-1 h-2 bg-white/60 rounded-full" />
          </div>
        </div>
      </section>

      {/* Stats Bar */}
      {showStats && (
      <section className="py-6 aurora border-y border-border/60">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            {[
              { value: stats.artisanCount, label: 'Artisans', icon: <Palette className="h-5 w-5 text-primary" /> },
              { value: stats.productCount, label: 'Artworks', icon: <Eye className="h-5 w-5 text-primary" /> },
              { value: stats.buyerCount, label: 'Happy Buyers', icon: <Users className="h-5 w-5 text-primary" /> },
              { value: stats.orderCount, label: 'Orders Placed', icon: <Star className="h-5 w-5 text-amber-500" /> },
            ].map((stat, i) => (
              <div key={i} className="flex flex-col items-center gap-1 reveal">
                <div className="flex items-center gap-2">
                  {stat.icon}
                  <span className="text-2xl md:text-3xl font-bold font-headline">{stat.value}+</span>
                </div>
                <span className="text-sm text-muted-foreground">{stat.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
      )}

      {/* Below-the-fold sections */}
      {/* content-visibility lets the browser skip layout/paint of sections
          until they approach the viewport (big win on low-end phones) */}
      <div className="cv-auto"><FeaturedProducts initialProducts={featured} /></div>
      <div className="cv-auto"><HowItWorks /></div>
      <div className="cv-auto"><AIFeatures /></div>
      <div className="cv-auto"><BuyersArtisans /></div>
      <div className="cv-auto"><AboutMission /></div>
      <div className="cv-auto"><CTASection /></div>
      <div className="cv-auto"><ContactSection /></div>
    </main>
  );
}
