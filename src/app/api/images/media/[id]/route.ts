import { ObjectId } from 'mongodb';
import { getDb } from '@/lib/mongodb';
import { getMedia } from '@/lib/media';
import { getRequester } from '@/lib/auth-server';

// Making-of photos are public (they appear on product and passport pages).
// Commission photos are private to the buyer, the artisan and admins.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await getMedia(id);
  if (!doc) return new Response('Not found', { status: 404 });

  let isPrivate = false;
  if (doc.kind === 'commission') {
    isPrivate = true;
    const user = await getRequester(req);
    if (!user) return new Response('Not found', { status: 404 });
    const uid = user._id.toString();
    if (user.role !== 'admin') {
      if (typeof doc.commissionId !== 'string' || !ObjectId.isValid(doc.commissionId)) return new Response('Not found', { status: 404 });
      const db = await getDb();
      const c = await db.collection('commissions').findOne(
        { _id: new ObjectId(doc.commissionId) },
        { projection: { buyerId: 1, artisanId: 1 } }
      );
      if (!c || (c.buyerId !== uid && c.artisanId !== uid)) return new Response('Not found', { status: 404 });
    }
  } else if (doc.kind !== 'process') {
    return new Response('Not found', { status: 404 });
  }

  const raw = doc.data?.buffer ?? doc.data;
  const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw || []);
  if (!bytes.length) return new Response('Not found', { status: 404 });

  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      'Content-Type': String(doc.mime || 'application/octet-stream'),
      'Content-Length': String(bytes.length),
      // Media is never edited in place: a new upload gets a new id
      'Cache-Control': isPrivate ? 'private, max-age=3600' : 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
    },
  });
}
