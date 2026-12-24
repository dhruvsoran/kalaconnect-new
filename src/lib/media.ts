// Server-only storage for extra images. Kept in their own collection so the
// products collection stays small and list pages stay fast.
import { Binary, ObjectId } from 'mongodb';
import { getDb } from '@/lib/mongodb';
import { checkImageDataUri, mediaIdFromUrl, mediaUrl, type MediaMime } from '@/lib/media-core';

export type MediaKind = 'process' | 'commission';

export const MAX_PROCESS_PHOTOS = 3;
export const MAX_MEDIA_BYTES = 700 * 1024;

type SaveInput = {
  kind: MediaKind;
  ownerId: string;
  productId?: string;
  commissionId?: string;
  dataUri: string;
};

export async function saveMedia(input: SaveInput): Promise<{ ok: true; id: string; url: string } | { ok: false; error: string }> {
  const check = checkImageDataUri(input.dataUri, MAX_MEDIA_BYTES);
  if (!check.ok) return check;
  const db = await getDb();
  const res = await db.collection('media').insertOne({
    kind: input.kind,
    ownerId: input.ownerId,
    productId: input.productId || null,
    commissionId: input.commissionId || null,
    mime: check.mime as MediaMime,
    size: check.bytes.length,
    data: new Binary(check.bytes),
    createdAt: new Date(),
  });
  const id = res.insertedId.toString();
  return { ok: true, id, url: mediaUrl(id) };
}

/**
 * Replace a product's making-of photos. Accepts new photos (data URIs) and
 * existing ones (our media URLs, only if they already belong to this product).
 * Returns the ordered list of URLs to store on the product.
 */
export async function syncProcessPhotos(params: {
  productId: string;
  ownerId: string;
  photos: unknown;
}): Promise<{ ok: true; urls: string[] } | { ok: false; error: string }> {
  const { productId, ownerId } = params;
  if (params.photos === undefined) return { ok: true, urls: [] };
  if (!Array.isArray(params.photos)) return { ok: false, error: 'Invalid making-of photos.' };
  if (params.photos.length > MAX_PROCESS_PHOTOS) return { ok: false, error: `Up to ${MAX_PROCESS_PHOTOS} making-of photos.` };

  const db = await getDb();
  const media = db.collection('media');
  const urls: string[] = [];
  for (const photo of params.photos) {
    const existingId = mediaIdFromUrl(photo);
    if (existingId) {
      const owned = await media.countDocuments({ _id: new ObjectId(existingId), kind: 'process', productId }, { limit: 1 });
      if (owned) urls.push(mediaUrl(existingId));
      continue;
    }
    const saved = await saveMedia({ kind: 'process', ownerId, productId, dataUri: String(photo) });
    if (!saved.ok) return saved;
    urls.push(saved.url);
  }
  return { ok: true, urls };
}

export async function getMedia(id: string) {
  if (!/^[a-f0-9]{24}$/.test(id)) return null;
  const db = await getDb();
  return db.collection('media').findOne({ _id: new ObjectId(id) });
}
