
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { ArrowRight } from 'lucide-react';
import { FadeIn } from '@/components/motion-wrapper';

export function CTASection() {
  return (
    <section className="py-16 md:py-24">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <FadeIn direction="up">
          {/* Statement panel: indigo → sindoor with a jaali lattice texture */}
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1B2150] via-[#26306B] to-[#B4411A] px-6 py-14 text-center text-white shadow-2xl shadow-primary/20 sm:px-12 md:py-20">
            <div className="jaali pointer-events-none absolute inset-0 opacity-[0.08]" aria-hidden="true" />
            <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(242,201,76,0.35),transparent_65%)]" aria-hidden="true" />
            <div className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(245,158,11,0.25),transparent_65%)]" aria-hidden="true" />

            <div className="relative">
              <h2 className="text-3xl md:text-5xl font-bold font-headline mb-6">
                Ready to Discover <span className="text-gradient-hero">Timeless Art</span>?
              </h2>
              <p className="text-lg text-white/85 mb-4 max-w-2xl mx-auto">
                Join our growing community of art lovers and artisans. Whether you are looking for authentic Madhubani paintings, Warli tribal art, Tanjore masterpieces, Pichwai devotional art, Rajasthani miniatures, handwoven textiles from across India, or traditional sculptures — कलाConnect connects you directly with the master craftspeople who create them.
              </p>
              <p className="text-white/75 mb-8 max-w-2xl mx-auto">
                Every purchase supports a traditional artisan family and helps preserve India&apos;s extraordinary cultural heritage. Browse our curated collection of authentic handcrafted Indian art, or if you are an artisan, join our platform to showcase your work to the world and receive fair compensation for your craft.
              </p>
              <div className="flex flex-col sm:flex-row justify-center gap-4">
                <Button size="lg" asChild className="btn-shine text-lg px-8 bg-white text-[#B4411A] hover:bg-white/90 shadow-lg">
                  <Link href="/explore">
                    Browse Artworks
                    <ArrowRight className="ml-2 h-5 w-5" />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild className="glass-hero text-lg px-8 text-white hover:bg-white/20 hover:text-white">
                  <Link href="/register?role=artisan">Become a Seller</Link>
                </Button>
              </div>
            </div>
          </div>
        </FadeIn>
      </div>
    </section>
  );
}
