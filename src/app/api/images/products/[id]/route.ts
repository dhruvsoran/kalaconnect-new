import { ObjectId } from 'mongodb';
import { getDb } from '@/lib/mongodb';
import { parseDataUri } from '@/lib/product-images';

// Serves product images that are stored as data URIs, so pages can reference
// a small cacheable URL instead of inlining megabytes of base64.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let oid: ObjectId;
  try {
    oid = new ObjectId(id);
  } catch {
    return new Response('Not found', { status: 404 });
  }

  const url = new URL(req.url);
  const index = Math.max(0, Math.min(20, parseInt(url.searchParams.get('i') || '0', 10) || 0));
  const versioned = url.searchParams.has('v');

  const db = await getDb();
  const product = await db.collection('products').findOne(
    { _id: oid },
    { projection: { image: 1, images: 1 } }
  );
  if (!product) return new Response('Not found', { status: 404 });

  const value: unknown = index === 0 ? product.image : product.images?.[index - 1];
  if (typeof value !== 'string' || !value) return new Response('Not found', { status: 404 });

  if (value.startsWith('https://')) {
    return Response.redirect(value, 302);
  }

  const parsed = parseDataUri(value);
  if (!parsed) return new Response('Not found', { status: 404 });

  return new Response(new Uint8Array(parsed.bytes), {
    status: 200,
    headers: {
      'Content-Type': parsed.mime,
      'Content-Length': String(parsed.bytes.length),
      // URLs carry ?v=<updatedAt>, so a changed image gets a new URL
      'Cache-Control': versioned
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=300, stale-while-revalidate=86400',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
}
