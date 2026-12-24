// Server-only: issuing and reading Kala Passports (one per handmade piece sold).
import { createHmac } from 'crypto';
import { ObjectId } from 'mongodb';
import { getDb } from '@/lib/mongodb';
import { cleanCraft, parseVideoUrl, type CraftDetails } from '@/lib/craft';
import {
  MAX_PASSPORTS_PER_LINE,
  newPassportCode,
  signPassport,
  verifyPassportSignature,
  type PassportSignedFields,
} from '@/lib/passport-core';

export type PassportDoc = {
  _id?: ObjectId;
  code: string;
  orderRef: string;        // orders._id as a string
  orderId: string;         // human order number, e.g. #KC1A2B3C4D
  itemIndex: number;
  unit: number;            // 1..quantity
  quantity: number;
  productId: string;
  commissionId: string;
  artisanId: string;
  artisanName: string;
  productName: string;
  category: string;
  image: string;
  craft: CraftDetails;
  makingVideoUrl: string;
  processPhotos: string[];
  isCommission: boolean;
  gift: { isGift: boolean; recipientName: string; message: string } | null;
  status: 'valid' | 'revoked';
  revokedReason?: string;
  issuedAt: Date;
  signature: string;
};

let secretCache: string | null = null;

/**
 * Signing key. PASSPORT_SECRET if set, otherwise a key derived from JWT_SECRET
 * (never the JWT secret itself), so no extra setup is needed to deploy.
 */
function passportSecret(): string {
  if (secretCache) return secretCache;
  const own = process.env.PASSPORT_SECRET;
  if (own && own.length >= 32) return (secretCache = own);
  const base = process.env.JWT_SECRET;
  if (!base) {
    if (process.env.NODE_ENV === 'production') throw new Error('PASSPORT_SECRET or JWT_SECRET is required in production');
    return (secretCache = 'dev-only-passport-secret-not-for-production');
  }
  return (secretCache = createHmac('sha256', base).update('kalaconnect/passport/v1').digest('hex'));
}

function signedFields(p: Pick<PassportDoc, 'code' | 'orderRef' | 'itemIndex' | 'unit' | 'artisanId' | 'productName' | 'issuedAt'>): PassportSignedFields {
  return {
    code: p.code, orderRef: p.orderRef, itemIndex: p.itemIndex, unit: p.unit,
    artisanId: p.artisanId, productName: p.productName, issuedAt: p.issuedAt,
  };
}

export function isPassportAuthentic(p: PassportDoc): boolean {
  try {
    return verifyPassportSignature(signedFields(p), p.signature, passportSecret());
  } catch {
    return false;
  }
}

let indexesReady: Promise<unknown> | null = null;
async function ensureIndexes() {
  if (!indexesReady) {
    indexesReady = (async () => {
      const db = await getDb();
      const col = db.collection('passports');
      await Promise.allSettled([
        col.createIndex({ code: 1 }, { unique: true }),
        col.createIndex({ orderRef: 1, itemIndex: 1, unit: 1 }, { unique: true }),
        col.createIndex({ artisanId: 1, issuedAt: -1 }),
      ]);
    })().catch(() => { indexesReady = null; });
  }
  return indexesReady;
}

function cleanGift(gift: any): PassportDoc['gift'] {
  if (!gift || gift.isGift !== true) return null;
  return {
    isGift: true,
    recipientName: typeof gift.recipientName === 'string' ? gift.recipientName.slice(0, 80) : '',
    message: typeof gift.message === 'string' ? gift.message.slice(0, 300) : '',
  };
}

/**
 * Create the passports for an order (idempotent — safe to call again).
 * Product details are copied at issue time, so the certificate stays the same
 * even if the artisan edits or removes the listing later.
 */
export async function issuePassportsForOrder(order: any): Promise<number> {
  if (!order?._id || !Array.isArray(order.items)) return 0;
  await ensureIndexes();
  const db = await getDb();
  const col = db.collection<PassportDoc>('passports');
  const orderRef = order._id.toString();
  const now = new Date();
  let created = 0;

  for (let itemIndex = 0; itemIndex < order.items.length; itemIndex++) {
    const item = order.items[itemIndex] || {};
    const quantity = Math.max(1, Math.min(MAX_PASSPORTS_PER_LINE, Number(item.quantity) || 1));
    let product: any = null;
    if (typeof item.productId === 'string' && ObjectId.isValid(item.productId)) {
      product = await db.collection('products').findOne(
        { _id: new ObjectId(item.productId) },
        { projection: { craft: 1, makingVideoUrl: 1, processPhotos: 1, category: 1 } }
      );
    }
    let commission: any = null;
    if (typeof item.commissionId === 'string' && ObjectId.isValid(item.commissionId)) {
      commission = await db.collection('commissions').findOne(
        { _id: new ObjectId(item.commissionId) },
        { projection: { craft: 1, size: 1, title: 1 } }
      );
    }
    const craft = cleanCraft(product?.craft || commission?.craft || {});
    if (commission?.size && !craft.dimensions) craft.dimensions = String(commission.size).slice(0, 80);

    for (let unit = 1; unit <= quantity; unit++) {
      const exists = await col.countDocuments({ orderRef, itemIndex, unit }, { limit: 1 });
      if (exists) continue;
      const base = {
        orderRef,
        itemIndex,
        unit,
        artisanId: String(item.artisanId || ''),
        productName: String(item.productName || 'Handmade piece').slice(0, 150),
        issuedAt: now,
      };
      // Retry on the (astronomically unlikely) code collision
      for (let attempt = 0; attempt < 3; attempt++) {
        const code = newPassportCode();
        const doc: PassportDoc = {
          ...base,
          code,
          orderId: String(order.orderId || ''),
          quantity,
          productId: typeof item.productId === 'string' ? item.productId : '',
          commissionId: typeof item.commissionId === 'string' ? item.commissionId : '',
          artisanName: String(item.artisanName || 'Artisan').slice(0, 100),
          category: String(product?.category || ''),
          image: typeof item.image === 'string' ? item.image : '',
          craft,
          makingVideoUrl: parseVideoUrl(product?.makingVideoUrl)?.url || '',
          processPhotos: Array.isArray(product?.processPhotos) ? product.processPhotos.slice(0, 3) : [],
          isCommission: !!item.commissionId,
          gift: cleanGift(order.gift),
          status: 'valid',
          signature: signPassport(signedFields({ ...base, code }), passportSecret()),
        };
        try {
          await col.insertOne(doc);
          created++;
          break;
        } catch (e: any) {
          if (e?.code !== 11000) throw e;
          // Duplicate (orderRef,itemIndex,unit) means another request issued it already
          const already = await col.countDocuments({ orderRef, itemIndex, unit }, { limit: 1 });
          if (already) break;
        }
      }
    }
  }
  return created;
}

export async function revokePassportsForOrder(orderRef: string, reason: string) {
  const db = await getDb();
  await db.collection('passports').updateMany(
    { orderRef, status: 'valid' },
    { $set: { status: 'revoked', revokedReason: reason.slice(0, 120), revokedAt: new Date() } }
  );
}

export async function getPassportByCode(code: string): Promise<PassportDoc | null> {
  const db = await getDb();
  return db.collection<PassportDoc>('passports').findOne({ code });
}

export async function getPassportsForOrder(orderRef: string): Promise<PassportDoc[]> {
  const db = await getDb();
  return db.collection<PassportDoc>('passports').find({ orderRef }).sort({ itemIndex: 1, unit: 1 }).toArray();
}
