import type { Metadata } from 'next';
import { HomePage } from '@/components/home-page';
import { getFeaturedProducts, getHomeStats } from '@/lib/home-data';

// Rendered on the server and refreshed every 5 minutes, so visitors get real
// numbers and products in the first HTML response instead of after JS loads
export const revalidate = 300;

export const metadata: Metadata = {
  title: { absolute: 'KalaConnect (कलाConnect) — Buy Handcrafted Indian Art Online' },
  description: 'Discover and shop authentic handcrafted Indian art. Support local artisans selling Madhubani paintings, Warli art, Tanjore paintings, sculptures, sarees, and traditional crafts directly to you.',
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: 'https://www.kalaconnect.me',
    siteName: 'KalaConnect',
    title: 'KalaConnect — Indian Art Marketplace',
    description: 'Discover and shop authentic handcrafted Indian art. Support local artisans selling paintings, sculptures, sarees, and traditional crafts.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'KalaConnect — Indian Art Marketplace',
    description: 'Discover and shop authentic handcrafted Indian art. Support local artisans.',
  },
  alternates: {
    canonical: 'https://www.kalaconnect.me',
  },
};

export default async function Page() {
  const [stats, featured] = await Promise.all([getHomeStats(), getFeaturedProducts(8)]);
  return <HomePage stats={stats} featured={featured} />;
}
