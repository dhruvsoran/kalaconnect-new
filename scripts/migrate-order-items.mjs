#!/usr/bin/env node
// One-off data repair (replaces the "self-heal" loop that used to run on every
// GET /api/db/orders request):
//   1. Fills missing artisanId / artisanName on order line items from products.
//   2. Replaces base64 data-URI images stored on order & cart line items with
//      the small /api/images/products/:id URL (keeps documents tiny).
//
// Usage:
//   node scripts/migrate-order-items.mjs           # dry run, prints what would change
//   node scripts/migrate-order-items.mjs --apply   # writes the changes
// Requires MONGODB_URI (and optional MONGODB_DB_NAME) in .env

import 'dotenv/config';
import { MongoClient, ObjectId } from 'mongodb';

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('MONGODB_URI is not set');
  process.exit(1);
}
const apply = process.argv.includes('--apply');
const client = new MongoClient(uri);

const imageUrl = (id) => `/api/images/products/${encodeURIComponent(id)}`;
const isData = (v) => typeof v === 'string' && v.startsWith('data:');

async function productFor(products, id, cache) {
  if (!id || !ObjectId.isValid(String(id))) return null;
  const key = String(id);
  if (!cache.has(key)) {
    cache.set(key, await products.findOne({ _id: new ObjectId(key) }, { projection: { artisanId: 1, artisanName: 1 } }));
  }
  return cache.get(key);
}

async function fixItems(items, products, cache) {
  let changed = false;
  for (const item of items || []) {
    const pid = item.productId || item.id;
    if (!item.artisanId && pid) {
      const p = await productFor(products, pid, cache);
      if (p) {
        item.artisanId = p.artisanId || '';
        item.artisanName = item.artisanName || p.artisanName || 'Unknown Artisan';
        changed = true;
      }
    }
    if (isData(item.image) && pid) {
      item.image = imageUrl(String(pid));
      changed = true;
    }
  }
  return changed;
}

try {
  await client.connect();
  const db = client.db(process.env.MONGODB_DB_NAME || undefined);
  const products = db.collection('products');
  const cache = new Map();

  for (const name of ['orders', 'carts']) {
    const col = db.collection(name);
    let scanned = 0;
    let updated = 0;
    for await (const doc of col.find({})) {
      scanned++;
      if (await fixItems(doc.items, products, cache)) {
        updated++;
        if (apply) await col.updateOne({ _id: doc._id }, { $set: { items: doc.items } });
      }
    }
    console.log(`${name}: scanned ${scanned}, ${apply ? 'updated' : 'would update'} ${updated}`);
  }
  if (!apply) console.log('Dry run only — re-run with --apply to write changes.');
} finally {
  await client.close();
}
