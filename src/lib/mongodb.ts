import { MongoClient, type Db } from 'mongodb';

const uri = process.env.MONGODB_URI || '';
const dbName = process.env.MONGODB_DB_NAME || undefined;

if (!uri) {
  throw new Error('MONGODB_URI environment variable is not set');
}

// Cache the *promise*, not the client: concurrent requests during a cold start
// would otherwise each open their own connection pool. Kept on globalThis so
// dev hot-reloads don't leak connections either.
const g = globalThis as unknown as {
  _kcMongoClientPromise?: Promise<MongoClient>;
  _kcIndexesPromise?: Promise<void>;
};

function getMongoClient(): Promise<MongoClient> {
  if (!g._kcMongoClientPromise) {
    const client = new MongoClient(uri, { maxPoolSize: 10, serverSelectionTimeoutMS: 10_000 });
    g._kcMongoClientPromise = client.connect().catch((err) => {
      g._kcMongoClientPromise = undefined; // allow retry on next request
      throw err;
    });
  }
  return g._kcMongoClientPromise;
}

async function createIndexes(db: Db) {
  const tasks: Array<Promise<unknown>> = [
    db.collection('users').createIndex(
      { email: 1 },
      { unique: true, collation: { locale: 'en', strength: 2 } }
    ),
    db.collection('products').createIndex({ status: 1, createdAt: -1 }),
    db.collection('products').createIndex({ artisanId: 1, createdAt: -1 }),
    db.collection('orders').createIndex({ buyerId: 1, createdAt: -1 }),
    db.collection('orders').createIndex({ 'items.artisanId': 1, createdAt: -1 }),
    db.collection('carts').createIndex({ userId: 1 }),
    db.collection('likes').createIndex({ productId: 1, userId: 1 }),
    db.collection('comments').createIndex({ productId: 1, createdAt: -1 }),
    db.collection('systemLogs').createIndex({ createdAt: -1 }),
    db.collection('verificationTokens').createIndex({ token: 1 }),
    db.collection('passwordResets').createIndex({ token: 1 }),
    db.collection('commissions').createIndex({ buyerId: 1, updatedAt: -1 }),
    db.collection('commissions').createIndex({ artisanId: 1, updatedAt: -1 }),
    db.collection('media').createIndex({ productId: 1 }),
    db.collection('media').createIndex({ commissionId: 1 }),
    db.collection('giftingEnquiries').createIndex({ createdAt: -1 }),
  ];
  const results = await Promise.allSettled(tasks);
  for (const r of results) {
    if (r.status === 'rejected') {
      // e.g. duplicate emails already exist — app-level checks still apply
      console.error('[mongodb] index creation failed:', (r.reason as Error)?.message);
    }
  }
}

export async function getDb(dbNameOverride?: string) {
  const client = await getMongoClient();
  const db = client.db(dbNameOverride || dbName);
  if (!g._kcIndexesPromise) {
    // Fire-and-forget: never block a request on index builds
    g._kcIndexesPromise = createIndexes(db).catch(() => undefined);
  }
  return db;
}
