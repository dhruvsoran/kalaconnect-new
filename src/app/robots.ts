import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        // Product photos are served from /api/images — Google must be able to
        // fetch them for image search and product rich results
        allow: ['/', '/api/images/'],
        disallow: ['/login', '/register', '/dashboard', '/admin', '/cart', '/checkout', '/api/', '/auth/', '/verify-email/'],
      },
    ],
    sitemap: 'https://www.kalaconnect.me/sitemap.xml',
  };
}
