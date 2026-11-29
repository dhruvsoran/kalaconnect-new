import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export const config = {
  matcher: ['/api/:path*'],
};

const PROD_ORIGINS = ['https://www.kalaconnect.me', 'https://kalaconnect.me'];
const DEV_ORIGINS = ['http://localhost:3000', 'http://127.0.0.1:3000'];

function allowedOrigins(): string[] {
  const extra = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const site = process.env.NEXT_PUBLIC_SITE_URL ? [process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')] : [];
  return [
    ...PROD_ORIGINS,
    ...site,
    ...extra,
    ...(process.env.NODE_ENV === 'production' ? [] : DEV_ORIGINS),
  ];
}

const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * CSRF protection for the JSON API.
 * Auth cookies are SameSite=Lax; on top of that every state-changing request
 * must come from our own origin. Browsers always send `Origin` on cross-origin
 * POST/PUT/PATCH/DELETE, and `Sec-Fetch-Site` covers the rest.
 */
export function middleware(request: NextRequest) {
  if (STATE_CHANGING.has(request.method)) {
    const origin = request.headers.get('origin');
    const fetchSite = request.headers.get('sec-fetch-site');
    const sameHost = origin ? safeHost(origin) === request.nextUrl.host : false;

    if (origin && !sameHost && !allowedOrigins().includes(origin)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (!origin && fetchSite === 'cross-site') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  }
  return NextResponse.next();
}

function safeHost(origin: string): string | null {
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}
