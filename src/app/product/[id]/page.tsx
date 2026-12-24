import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { getDb } from '@/lib/mongodb';
import { ObjectId } from 'mongodb';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { ProductSchema } from '@/components/seo/ProductSchema';
import { BreadcrumbSchema } from '@/components/seo/BreadcrumbSchema';
import { ProductDetailClient } from './ProductDetailClient';
import { withImageUrls } from '@/lib/product-images';
import { BadgeCheck, MapPin, Palette, Ruler, Hammer, Layers, PlayCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProductStory } from '@/components/product-story';
import { CommissionRequestDialog } from '@/components/commissions/commission-request-dialog';
import { cleanCraft, hasCraftDetails, parseVideoUrl, videoEmbedUrl, type CraftDetails } from '@/lib/craft';
import { mediaIdFromUrl } from '@/lib/media-core';

const SITE_URL = 'https://www.kalaconnect.me';
const absolute = (src: string) => (src && src.startsWith('/') ? `${SITE_URL}${src}` : src);

interface ProductDoc {
  _id: ObjectId;
  name: string;
  description: string;
  price: number;
  image: string;
  images?: string[];
  category?: string;
  tags?: string[];
  artisanId: string;
  artisanName: string;
  status: string;
  stock?: number;
  nameHi?: string;
  descriptionHi?: string;
  craft?: Partial<CraftDetails>;
  makingVideoUrl?: string;
  processPhotos?: string[];
  createdAt: Date;
}

async function getProduct(id: string) {
  try {
    if (!ObjectId.isValid(id)) return null;
    const db = await getDb();
    const product = await db.collection<ProductDoc>('products').findOne(
      { _id: new ObjectId(id), status: 'Active' }
    );
    if (!product) return null;
    const pid = product._id.toString();
    // Image bytes are served by /api/images/products/:id, not inlined as base64
    return withImageUrls({ ...product, _id: pid }, pid);
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const product = await getProduct(id);
  if (!product) return { title: 'Product Not Found' };
  return {
    title: `${product.name} — Handcrafted by ${product.artisanName}`,
    description: (product.description || '').slice(0, 160),
    openGraph: {
      title: product.name,
      description: (product.description || '').slice(0, 200),
      images: product.image ? [{ url: absolute(product.image), width: 800, height: 800 }] : undefined,
    },
    alternates: {
      canonical: `https://www.kalaconnect.me/product/${id}`,
    },
  };
}

export const revalidate = 60;

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = await getProduct(id);

  if (!product) {
    notFound();
  }

  const allImages = [product.image, ...(product.images || [])].filter(Boolean);
  const craft = cleanCraft(product.craft || {});
  const video = parseVideoUrl(product.makingVideoUrl);
  const embed = videoEmbedUrl(video);
  // Only our own media URLs are rendered
  const processPhotos = (product.processPhotos || []).filter((u) => !!mediaIdFromUrl(u)).slice(0, 3);
  const craftRows = [
    { icon: Palette, label: 'Art form', value: craft.heritage },
    { icon: Hammer, label: 'Technique', value: craft.technique },
    { icon: Layers, label: 'Materials', value: craft.materials },
    { icon: Ruler, label: 'Size', value: craft.dimensions },
    { icon: MapPin, label: 'Made in', value: craft.origin },
  ].filter((r) => r.value);
  const showMaking = hasCraftDetails(craft) || processPhotos.length > 0 || !!video;

  return (
    <main className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 max-w-6xl">
      <nav className="mb-8 text-sm text-muted-foreground">
        <Link href="/" className="hover:text-foreground">Home</Link>
        <span className="mx-2">/</span>
        <Link href="/explore" className="hover:text-foreground">Explore</Link>
        <span className="mx-2">/</span>
        <span>{product.name}</span>
      </nav>

      <ProductSchema
        name={product.name}
        description={product.description}
        image={absolute(product.image)}
        price={product.price}
        availability={typeof product.stock === 'number' && product.stock <= 0 ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock'}
        brand={product.artisanName}
        sku={product._id}
        url={`${SITE_URL}/product/${product._id}`}
      />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: SITE_URL },
          { name: 'Explore', url: `${SITE_URL}/explore` },
          { name: product.name, url: `${SITE_URL}/product/${product._id}` },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
        <div className="space-y-4">
          <div className="group relative aspect-square rounded-2xl overflow-hidden border shadow-xl shadow-primary/10">
            <Image
              src={product.image}
              alt={product.name}
              fill
              className="object-cover transition-transform duration-700 group-hover:scale-105"
              priority
              sizes="(max-width: 1024px) 100vw, 50vw"
            />
          </div>
          {allImages.length > 1 && (
            <div className="grid grid-cols-4 gap-2">
              {allImages.slice(0, 4).map((img, i) => (
                <div key={i} className="relative aspect-square rounded-md overflow-hidden border">
                  <Image src={img} alt={`${product.name} view ${i + 1}`} fill className="object-cover" sizes="150px" />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div>
            {product.category && (
              <Badge variant="secondary" className="mb-2">{product.category}</Badge>
            )}
            <h1 className="text-3xl font-headline font-bold">{product.name}</h1>
            <p className="text-sm text-muted-foreground mt-2">
              by <span className="font-medium text-foreground">{product.artisanName}</span>
            </p>
          </div>

          <div className="text-3xl font-bold text-primary">
            ₹{(Number(product.price) || 0).toLocaleString('en-IN')}
          </div>
          {typeof product.stock === 'number' && (
            <p className={product.stock > 0 ? 'text-sm text-muted-foreground' : 'text-sm font-medium text-destructive'}>
              {product.stock <= 0 ? 'Sold out' : product.stock === 1 ? 'One-of-a-kind — only 1 available' : `${product.stock} available`}
            </p>
          )}

          <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-3">
            <BadgeCheck className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <p className="text-sm">
              <span className="font-semibold">Comes with a Kala Passport</span>
              <span className="text-muted-foreground"> — a card with a QR code that proves this piece is handmade by {product.artisanName}. </span>
              <Link href="/verify" className="text-primary hover:underline">How it works</Link>
            </p>
          </div>

          <ProductStory description={product.description} descriptionHi={product.descriptionHi} nameHi={product.nameHi} />

          {product.tags && product.tags.length > 0 && (
            <div>
              <h2 className="text-lg font-semibold mb-2">Tags</h2>
              <div className="flex flex-wrap gap-2">
                {product.tags.map((tag: string) => (
                  <Badge key={tag} variant="outline" className="text-xs">{tag}</Badge>
                ))}
              </div>
            </div>
          )}

          <div className="pt-4 space-y-3">
            <p className="text-sm text-muted-foreground">
              This artwork is handcrafted with care. Each piece is unique and may have slight variations, which is a hallmark of authentic handcrafted art.
            </p>
          </div>

          <Card className="bg-muted/50">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
                  {product.artisanName.charAt(0)}
                </div>
                <div>
                  <p className="font-medium">{product.artisanName}</p>
                  <p className="text-xs text-muted-foreground">Verified Artisan on कलाConnect</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <ProductDetailClient product={product} />
          <CommissionRequestDialog productId={product._id} productName={product.name} artisanId={product.artisanId} artisanName={product.artisanName} />
        </div>
      </div>

      {showMaking && (
        <section className="mt-14" aria-labelledby="how-made">
          <h2 id="how-made" className="text-2xl font-headline font-bold mb-6">How it&apos;s made</h2>
          <div className="grid gap-8 lg:grid-cols-2">
            <div className="space-y-4">
              {craftRows.length > 0 && (
                <dl className="glass-card rounded-2xl p-5 space-y-3">
                  {craftRows.map(({ icon: Icon, label, value }) => (
                    <div key={label} className="flex gap-3 text-sm">
                      <Icon className="h-4 w-4 mt-0.5 text-primary shrink-0" aria-hidden />
                      <div><dt className="font-medium">{label}</dt><dd className="text-muted-foreground">{value}</dd></div>
                    </div>
                  ))}
                </dl>
              )}
              {processPhotos.length > 0 && (
                <div className="grid grid-cols-3 gap-3">
                  {processPhotos.map((src, i) => (
                    <div key={src} className="relative aspect-square rounded-lg overflow-hidden border">
                      <Image src={src} alt={`${product.artisanName} making ${product.name}, step ${i + 1}`} fill className="object-cover" sizes="(max-width: 1024px) 33vw, 200px" />
                    </div>
                  ))}
                </div>
              )}
            </div>
            {embed ? (
              <div className="relative aspect-video rounded-2xl overflow-hidden border self-start">
                <iframe
                  src={embed}
                  title={`Making of ${product.name}`}
                  className="absolute inset-0 h-full w-full"
                  loading="lazy"
                  allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                  referrerPolicy="strict-origin-when-cross-origin"
                  sandbox="allow-scripts allow-same-origin allow-presentation"
                  allowFullScreen
                />
              </div>
            ) : video ? (
              <Button asChild variant="outline" className="self-start">
                <a href={video.url} target="_blank" rel="noopener noreferrer nofollow"><PlayCircle className="h-4 w-4 mr-2" /> Watch the making-of video</a>
              </Button>
            ) : null}
          </div>
        </section>
      )}
    </main>
  );
}
