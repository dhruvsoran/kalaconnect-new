import { NextResponse } from 'next/server';
import { getHomeStats } from '@/lib/home-data';

export async function GET() {
  const stats = await getHomeStats();
  return NextResponse.json(stats, {
    // Counts don't need to be live — let the CDN/browser reuse them
    headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600' },
  });
}
