import type { Metadata } from 'next';
import { getDb } from '@/lib/mongodb';
import ExploreContent from './ExploreContent';
import { withImageUrls } from '@/lib/product-images';

export const metadata: Metadata = {
  title: 'Explore Artworks',
  description: 'Browse authentic handcrafted Indian art for sale. Shop Madhubani paintings, Warli tribal art, Tanjore gold-leaf paintings, Pichwai devotional art, Rajasthani miniatures, handwoven Banarasi silk sarees, Kanchipuram weaves, traditional Indian sculptures, and more. Direct from verified artisans. Fair prices, pan-India delivery with cash on delivery.',
  alternates: { canonical: 'https://www.kalaconnect.me/explore' },
  openGraph: {
    title: 'Explore Artworks | कलाConnect',
    description: 'Browse authentic handcrafted Indian art for sale — Madhubani, Warli, Tanjore, Pichwai, miniatures, textiles, and sculptures directly from verified artisans.',
    url: 'https://www.kalaconnect.me/explore',
  },
};

export const revalidate = 60;

async function getProducts() {
  try {
    const db = await getDb();
    const col = db.collection('products');
    // Images are referenced by URL (served + cached by /api/images/products/:id)
    // instead of being inlined into the HTML/RSC payload as base64
    const items = await col
      .find({ status: 'Active' })
      .project({ name: 1, description: 1, price: 1, image: 1, artisanName: 1, artisanId: 1, status: 1, stock: 1, category: 1, tags: 1, createdAt: 1, updatedAt: 1 })
      .sort({ createdAt: -1 })
      .limit(200)
      .toArray();
    return items.map((it: any) => {
      const id = it._id.toString();
      const p: any = withImageUrls({ ...it, id }, id);
      return {
        id,
        name: p.name,
        description: p.description,
        price: p.price,
        image: p.image,
        artisanName: p.artisanName,
        status: p.status,
        category: p.category,
        tags: p.tags,
        artisanId: p.artisanId,
        stock: typeof p.stock === 'number' ? p.stock : null,
      };
    });
  } catch {
    return null; // DB unavailable — let the client retry
  }
}

export default async function ExplorePage() {
  const products = await getProducts();
  // An empty list from a healthy DB is final; only refetch on the client if
  // the server couldn't load products (avoids a loading flash + layout shift)
  return <ExploreContent initialProducts={products ?? []} serverLoaded={products !== null} />;
}
