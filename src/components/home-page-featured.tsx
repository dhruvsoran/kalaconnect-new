// Server component: products arrive from the server (ISR); the row scrolls with
// CSS scroll-snap instead of a JS carousel.
import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Palette, ArrowRight } from 'lucide-react';
import { FadeIn } from '@/components/motion-wrapper';
import { TTSButton } from '@/components/ui/tts-button';

type Product = {
  id: string;
  name: string;
  description: string;
  price: number;
  image: string;
  artisanName: string;
  status: string;
};

export function FeaturedProducts({ initialProducts = [] }: { initialProducts?: Product[] }) {
  const featuredProducts = initialProducts;

  return (
    <section className="py-16 md:py-24 aurora">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <FadeIn direction="up" className="text-center mb-12">
          <Badge variant="outline" className="mb-4">Curated For You</Badge>
          <h2 className="text-3xl md:text-5xl font-bold font-headline">
            Featured <span className="text-gradient">Creations</span>
          </h2>
          <p className="mt-4 max-w-2xl mx-auto text-muted-foreground text-lg">
            Handpicked masterpieces from our talented artisans
          </p>
        </FadeIn>

        {featuredProducts.length > 0 ? (
          <FadeIn direction="up" delay={0.2}>
            <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 [scrollbar-width:thin]">
              {featuredProducts.map((product, i) => (
                <div key={product.id} className="w-[78%] shrink-0 snap-start sm:w-[45%] lg:w-[31%] xl:w-[23.5%]">
                  <ProductCard product={product} index={i} />
                </div>
              ))}
            </div>
          </FadeIn>
        ) : (
          <div className="text-center py-16 text-muted-foreground">
            <Palette className="h-16 w-16 mx-auto mb-4 opacity-20" />
            <p className="text-lg mb-2">Artworks Coming Soon</p>
            <p className="text-sm max-w-md mx-auto">We are inviting traditional Indian artisans to showcase their craft. In the meantime, explore our <Link href="/guide" className="text-primary underline">guide to Indian art</Link> or read our <Link href="/blog" className="text-primary underline">blog</Link> to learn about Madhubani, Warli, Tanjore, and other magnificent art traditions.</p>
          </div>
        )}

        <FadeIn direction="up" delay={0.4} className="text-center mt-12">
          <div className="transition-transform duration-200 hover:scale-[1.03] active:scale-[0.97]">
            <Button asChild size="lg" variant="outline">
              <Link href="/explore">
                View All Artworks
                <ArrowRight className="ml-2 h-5 w-5" />
              </Link>
            </Button>
          </div>
        </FadeIn>
      </div>
    </section>
  );
}

function ProductCard({ product, index }: { product: Product; index: number }) {
  return (
    <div>
      <FadeIn direction="up" delay={index * 0.05}>
        <Card className="overflow-hidden group h-full glass card-lift">
          <div className="relative aspect-square overflow-hidden">
            <Image
              src={product.image}
              alt={product.name}
              fill
              className="object-cover group-hover:scale-110 transition-transform duration-700"
             
              sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
              quality={60}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            <div className="absolute top-2 right-2 z-10">
              <TTSButton text={`${product.name}. Created by ${product.artisanName}. ${product.description}`} />
            </div>
            <div className="absolute bottom-4 left-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
              <Button size="sm" asChild className="w-full">
                <Link href={`/product/${product.id}`}>View Details</Link>
              </Button>
            </div>
          </div>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground mb-1">by <span><span>{product.artisanName}</span></span></p>
            <h3 className="font-bold font-headline text-sm line-clamp-1">{product.name}</h3>
            <div className="flex items-center justify-between mt-2">
              <span>
                ₹{product.price}
              </span>
            </div>
          </CardContent>
        </Card>
      </FadeIn>
    </div>
  );
}
