import { sanitizeInput, sanitizeMultiline } from '@/lib/validation';
import { validateImageInput } from '@/lib/product-images';
import { normalizeCategory } from '@/lib/categories';
import { cleanCraft, parseVideoUrl } from '@/lib/craft';

export const PRODUCT_STATUSES = ['Active', 'Draft', 'Archived'];

function str(value: unknown, max = 1000): string {
  return typeof value === 'string' ? sanitizeInput(value, max) : '';
}

/**
 * Whitelist + validate product fields coming from a client (API route or
 * server action). `partial` = update: only provided fields are returned.
 */
export function buildProductFields(body: any, { partial }: { partial: boolean }): { ok: true; fields: Record<string, any> } | { ok: false; error: string } {
  const fields: Record<string, any> = {};
  const has = (k: string) => body?.[k] !== undefined;

  if (!partial || has('name')) {
    const name = str(body?.name, 150);
    if (!name) return { ok: false, error: 'Product name is required' };
    fields.name = name;
  }
  if (!partial || has('description')) {
    fields.description = typeof body?.description === 'string' ? sanitizeMultiline(body.description, 5000) : '';
  }
  if (!partial || has('price')) {
    const price = Number(body?.price);
    if (!Number.isFinite(price) || price < 0 || price > 10_000_000) return { ok: false, error: 'Invalid price' };
    fields.price = Math.round(price * 100) / 100;
  }
  if (!partial || has('stock')) {
    const stock = Number(body?.stock ?? 0);
    if (!Number.isInteger(stock) || stock < 0 || stock > 100_000) return { ok: false, error: 'Invalid stock' };
    fields.stock = stock;
  }
  if (!partial || has('category')) fields.category = normalizeCategory(body?.category);
  if (has('tags')) {
    fields.tags = Array.isArray(body.tags) ? body.tags.map((t: unknown) => str(t, 50)).filter(Boolean).slice(0, 20) : [];
  }
  if (!partial || has('status')) {
    fields.status = PRODUCT_STATUSES.includes(body?.status) ? body.status : 'Draft';
  }
  if (!partial || has('image')) {
    const check = validateImageInput(body?.image);
    if (!check.ok) return { ok: false, error: check.error };
    if (check.kind !== 'unchanged') fields.image = check.value;
    else if (!partial) return { ok: false, error: 'Please upload an image' };
  }
  // Hindi listing (optional) — shown with a हिंदी toggle on the product page
  if (has('nameHi')) fields.nameHi = str(body.nameHi, 150);
  if (has('descriptionHi')) {
    fields.descriptionHi = typeof body.descriptionHi === 'string' ? sanitizeMultiline(body.descriptionHi, 5000) : '';
  }
  // "How it's made" details, used on the product page and the Kala Passport
  if (has('craft')) fields.craft = cleanCraft(body.craft);
  if (has('makingVideoUrl')) {
    const raw = typeof body.makingVideoUrl === 'string' ? body.makingVideoUrl.trim() : '';
    if (!raw) fields.makingVideoUrl = '';
    else {
      const video = parseVideoUrl(raw);
      if (!video) return { ok: false, error: 'Making-of video must be a YouTube or Instagram link.' };
      fields.makingVideoUrl = video.url;
    }
  }
  if (has('images')) {
    if (!Array.isArray(body.images) || body.images.length > 8) return { ok: false, error: 'Too many images' };
    const images: string[] = [];
    for (const img of body.images) {
      const check = validateImageInput(img);
      if (!check.ok) return { ok: false, error: check.error };
      if (check.kind === 'unchanged') return { ok: false, error: 'Re-upload gallery images to change them' };
      images.push(check.value);
    }
    fields.images = images;
  }
  return { ok: true, fields };
}

