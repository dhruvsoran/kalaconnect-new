/**
 * Product images are stored in MongoDB as data URIs (legacy) or https URLs.
 * Sending data URIs inside every API/HTML response made pages megabytes large,
 * so responses now carry a small URL to /api/images/products/:id instead and
 * the browser/CDN caches the bytes separately.
 */

export const IMAGE_ROUTE_PREFIX = '/api/images/products/';
export const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024; // decoded size cap
export const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];

const DATA_URI_RE = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i;

export function isDataUri(value: unknown): boolean {
  return typeof value === 'string' && value.startsWith('data:');
}

function versionOf(doc: any): string {
  const d = doc?.updatedAt || doc?.createdAt;
  const t = d ? new Date(d).getTime() : 0;
  return Number.isFinite(t) && t > 0 ? String(t) : '1';
}

export function productImageUrl(productId: string, version?: string, index = 0): string {
  const qs = new URLSearchParams();
  if (version) qs.set('v', version);
  if (index > 0) qs.set('i', String(index));
  const q = qs.toString();
  return `${IMAGE_ROUTE_PREFIX}${encodeURIComponent(productId)}${q ? `?${q}` : ''}`;
}

/** Replace embedded data-URI images on a product with cacheable URLs. */
export function withImageUrls<T extends Record<string, any>>(doc: T, idOverride?: string): T {
  const id = idOverride || doc?.id || doc?._id?.toString?.();
  if (!id) return doc;
  const v = versionOf(doc);
  const out: any = { ...doc };
  if (isDataUri(out.image)) out.image = productImageUrl(id, v, 0);
  if (Array.isArray(out.images)) {
    out.images = out.images.map((img: unknown, i: number) => (isDataUri(img) ? productImageUrl(id, v, i + 1) : img));
  }
  return out;
}

/** Replace data-URI images on cart/order line items with their product's image URL. */
export function lineItemsWithImageUrls(items: any[] | undefined): any[] {
  if (!Array.isArray(items)) return [];
  return items.map((item) => {
    if (!isDataUri(item?.image)) return item;
    const pid = item.productId || item.id;
    // Unversioned URL: short cache, since the product image may change later
    return { ...item, image: pid ? productImageUrl(String(pid)) : '' };
  });
}

export function parseDataUri(value: string): { mime: string; bytes: Buffer } | null {
  const m = DATA_URI_RE.exec(value);
  if (!m) return null;
  const mime = m[1].toLowerCase();
  if (!ALLOWED_IMAGE_MIME.includes(mime)) return null;
  try {
    const bytes = Buffer.from(m[2].replace(/\s/g, ''), 'base64');
    return bytes.length ? { mime, bytes } : null;
  } catch {
    return null;
  }
}

export type ImageCheck =
  | { ok: true; kind: 'data' | 'url' | 'unchanged'; value: string }
  | { ok: false; error: string };

/** Validate an image value coming from a client before it is stored. */
export function validateImageInput(value: unknown): ImageCheck {
  if (typeof value !== 'string' || !value) return { ok: false, error: 'Image is required.' };
  if (value.startsWith(IMAGE_ROUTE_PREFIX)) return { ok: true, kind: 'unchanged', value };
  if (isDataUri(value)) {
    const parsed = parseDataUri(value);
    if (!parsed) return { ok: false, error: 'Unsupported image type. Use JPG, PNG or WebP.' };
    if (parsed.bytes.length > MAX_IMAGE_BYTES) return { ok: false, error: 'Image is too large (max 1.5 MB).' };
    return { ok: true, kind: 'data', value };
  }
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:') return { ok: false, error: 'Image URL must use https.' };
    if (value.length > 2048) return { ok: false, error: 'Image URL is too long.' };
    return { ok: true, kind: 'url', value };
  } catch {
    return { ok: false, error: 'Invalid image.' };
  }
}
