import { getDb } from '@/lib/mongodb';
import { withImageUrls } from '@/lib/product-images';

export type HomeStats = { productCount: number; artisanCount: number; buyerCount: number; orderCount: number };
export type FeaturedProduct = {
  id: string;
  name: string;
  description: string;
  price: number;
  image: string;
  artisanName: string;
  status: string;
};

const EMPTY_STATS: HomeStats = { productCount: 0, artisanCount: 0, buyerCount: 0, orderCount: 0 };

export async function getHomeStats(): Promise<HomeStats> {
  try {
    const db = await getDb();
    const [productCount, artisanCount, buyerCount, orderCount] = await Promise.all([
      db.collection('products').countDocuments({ status: 'Active' }),
      db.collection('users').countDocuments({ role: 'artisan' }),
      db.collection('users').countDocuments({ role: 'buyer' }),
      db.collection('orders').estimatedDocumentCount(),
    ]);
    return { productCount, artisanCount, buyerCount, orderCount };
  } catch {
    return EMPTY_STATS;
  }
}

export async function getFeaturedProducts(limit = 8): Promise<FeaturedProduct[]> {
  try {
    const db = await getDb();
    const items = await db
      .collection('products')
      .find({ status: 'Active' })
      .project({ name: 1, description: 1, price: 1, image: 1, artisanName: 1, status: 1, createdAt: 1, updatedAt: 1 })
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray();
    return items.map((it) => {
      const id = it._id.toString();
      const p: any = withImageUrls({ ...(it as any), id }, id);
      return {
        id,
        name: p.name || '',
        description: typeof p.description === 'string' ? p.description.slice(0, 300) : '',
        price: typeof p.price === 'number' ? p.price : 0,
        image: p.image || '',
        artisanName: p.artisanName || 'Unknown Artisan',
        status: p.status || 'Active',
      };
    });
  } catch {
    return [];
  }
}
