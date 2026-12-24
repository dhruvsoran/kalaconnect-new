// End-to-end checks of commissions, passports and media access against an
// in-memory database (tests/support/fake-mongodb.ts). Run: npm test
process.env.JWT_SECRET = 'test-secret-0123456789abcdef0123456789abcdef';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { ObjectId } from 'mongodb';
import { fakeDb, resetFakeDb } from './support/fake-mongodb';
import { createCommission, actOnCommission, getCommission } from '../src/lib/commissions-server';
import { changeOrderStatus } from '../src/lib/orders-server';
import { getPassportsForOrder, isPassportAuthentic, issuePassportsForOrder } from '../src/lib/passport';
import { syncProcessPhotos, saveMedia } from '../src/lib/media';
import { issueToken } from '../src/lib/auth-server';
import { GET as getMediaRoute } from '../src/app/api/images/media/[id]/route';

const PNG = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a5c50000000049454e44ae426082', 'hex').toString('base64');

let buyer: any, artisan: any, stranger: any, admin: any, product: any;

async function user(name: string, role: string) {
  const doc = { name, email: `${name.toLowerCase()}@example.com`, role, emailVerified: true, tokenVersion: 0 };
  await fakeDb.collection('users').insertOne(doc);
  return doc;
}
const id = (u: any) => u._id.toString();
const asActor = (u: any) => ({ id: id(u), role: u.role, name: u.name, email: u.email });

beforeEach(async () => {
  resetFakeDb();
  buyer = await user('Buyer', 'buyer');
  artisan = await user('Artisan', 'artisan');
  stranger = await user('Stranger', 'buyer');
  admin = await user('Admin', 'admin');
  product = { name: 'Madhubani Fish', price: 2500, stock: 3, status: 'Active', artisanId: id(artisan), artisanName: 'Artisan', image: '/img.png', craft: { heritage: 'Mithila', origin: 'Madhubani, Bihar' } };
  await fakeDb.collection('products').insertOne(product);
});

const request = (over: any = {}) => ({ productId: product._id.toString(), title: 'Wedding portrait', brief: 'A Madhubani portrait of the couple with fish and peacocks.', size: '18x24 in', occasion: 'Wedding', budget: 6000, ...over });
const shipping = { name: 'Buyer', address: '12 MG Road', city: 'Meerut', pincode: '250001' };

test('commission: full happy path creates one order, a passport, and completes on delivery', async () => {
  const created = await createCommission(buyer, request());
  assert.ok(created.ok, JSON.stringify(created));
  const cid = (created as any).data.id;

  // Buyer cannot quote their own request; artisan can
  assert.equal((await actOnCommission(cid, buyer, { action: 'quote', price: 5000, days: 10 })).ok, false);
  const quoted = await actOnCommission(cid, artisan, { action: 'quote', price: 5500, days: 12, note: 'Includes frame' });
  assert.ok(quoted.ok);
  assert.equal((quoted as any).data.quoteVersion, 1);

  // Stale quote version is refused (artisan changed the price)
  await actOnCommission(cid, artisan, { action: 'quote', price: 5800, days: 12 });
  const stale = await actOnCommission(cid, buyer, { action: 'accept', quoteVersion: 1, shipping });
  assert.equal(stale.ok, false);
  assert.equal((stale as any).code, 409);

  // Missing address is refused
  assert.equal((await actOnCommission(cid, buyer, { action: 'accept', quoteVersion: 2, shipping: { ...shipping, pincode: '12' } })).ok, false);

  const accepted = await actOnCommission(cid, buyer, { action: 'accept', quoteVersion: 2, shipping });
  assert.ok(accepted.ok, JSON.stringify(accepted));
  const c = (accepted as any).data;
  assert.equal(c.status, 'InProgress');
  const orders = await fakeDb.collection('orders').find({}).toArray();
  assert.equal(orders.length, 1);
  assert.equal(orders[0].total, 5800); // price comes from the server-side quote
  assert.equal(orders[0].status, 'Confirmed');
  assert.equal(orders[0].items[0].commissionId, cid);

  // Accepting twice doesn't create a second order
  assert.equal((await actOnCommission(cid, buyer, { action: 'accept', quoteVersion: 2, shipping })).ok, false);
  assert.equal(await fakeDb.collection('orders').countDocuments({}), 1);

  const passports = await getPassportsForOrder(orders[0]._id.toString());
  assert.equal(passports.length, 1);
  assert.ok(isPassportAuthentic(passports[0]));
  assert.equal(passports[0].isCommission, true);
  assert.equal(passports[0].craft.heritage, 'Mithila');

  // Only the artisan can mark it ready
  assert.equal((await actOnCommission(cid, buyer, { action: 'ready' })).ok, false);
  assert.ok((await actOnCommission(cid, artisan, { action: 'ready', text: 'Done!', photo: PNG })).ok);
  assert.ok((await actOnCommission(cid, buyer, { action: 'message', text: 'Lovely, thank you' })).ok);

  // Order moves on; delivery completes the commission
  assert.ok((await changeOrderStatus({ orderId: orders[0]._id.toString(), status: 'Shipped', actor: asActor(artisan) })).ok);
  assert.ok((await changeOrderStatus({ orderId: orders[0]._id.toString(), status: 'Delivered', actor: asActor(artisan) })).ok);
  const done = await getCommission(cid, buyer);
  assert.equal((done as any).data.status, 'Completed');
  assert.equal((await actOnCommission(cid, buyer, { action: 'message', text: 'hi' })).ok, false); // closed
});

test('commission: access control and input limits', async () => {
  const created = await createCommission(buyer, request());
  const cid = (created as any).data.id;
  // Strangers get "not found", not "forbidden"
  assert.deepEqual(await getCommission(cid, stranger), { ok: false, error: 'Not found', code: 404 });
  assert.equal(((await actOnCommission(cid, stranger, { action: 'quote', price: 1000, days: 2 })) as any).code, 404);
  assert.equal(((await actOnCommission('not-an-id', buyer, { action: 'message', text: 'x' })) as any).code, 404);
  // Admin may view and cancel, but not quote or accept on someone's behalf
  assert.ok((await getCommission(cid, admin)).ok);
  assert.equal((await actOnCommission(cid, admin, { action: 'quote', price: 1000, days: 2 })).ok, false);
  // Unknown or injected actions
  assert.equal((await actOnCommission(cid, artisan, { action: '$set' })).ok, false);
  // Price / days limits
  assert.equal((await actOnCommission(cid, artisan, { action: 'quote', price: -5, days: 2 })).ok, false);
  assert.equal((await actOnCommission(cid, artisan, { action: 'quote', price: 1000, days: 9999 })).ok, false);
  assert.equal((await actOnCommission(cid, artisan, { action: 'quote', price: { $gt: 0 }, days: 2 })).ok, false);
  // Not a real image
  assert.equal((await actOnCommission(cid, buyer, { action: 'message', text: 'see', photo: 'data:image/png;base64,PHNjcmlwdD4=' })).ok, false);

  // Creation rules
  assert.equal((await createCommission(null, request())).ok, false);
  assert.equal((await createCommission(artisan, request())).ok, false); // artisan role
  assert.equal((await createCommission({ ...artisan, role: 'buyer' }, request())).ok, false); // own product
  assert.equal((await createCommission(buyer, request({ budget: 10 }))).ok, false);
  assert.equal((await createCommission(buyer, request({ brief: 'short' }))).ok, false);
  assert.equal((await createCommission(buyer, request({ productId: { $ne: null } }))).ok, false);
  // At most 3 open requests with the same artisan
  await createCommission(buyer, request());
  await createCommission(buyer, request());
  const fourth = await createCommission(buyer, request());
  assert.equal((fourth as any).code, 429);
});

test('commission photos are private to the two people involved', async () => {
  const created = await createCommission(buyer, request({ referencePhotos: [PNG] }));
  assert.ok(created.ok, JSON.stringify(created));
  const url: string = (created as any).data.referencePhotos[0];
  const mediaId = url.split('/').pop()!;
  const call = (u: any) => getMediaRoute(new Request(`http://x${url}`, { headers: u ? { cookie: `auth_token=${issueToken(u)}` } : {} }), { params: Promise.resolve({ id: mediaId }) });
  assert.equal((await call(null)).status, 404);
  assert.equal((await call(stranger)).status, 404);
  const ok = await call(artisan);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('content-type'), 'image/png');
  assert.equal(ok.headers.get('x-content-type-options'), 'nosniff');
  assert.match(ok.headers.get('cache-control') || '', /private/);
  assert.equal((await call(buyer)).status, 200);
  assert.equal((await call(admin)).status, 200);
});

test('passports: one per piece, idempotent, revoked on cancel, tamper-evident', async () => {
  const order = {
    orderId: '#KCTEST', items: [{ productId: product._id.toString(), productName: product.name, artisanId: id(artisan), artisanName: 'Artisan', price: 2500, quantity: 2, image: '' }],
    total: 5000, status: 'Processing', buyerId: id(buyer), stockReserved: false, statusHistory: [], gift: { isGift: true, recipientName: 'Priya', message: 'Happy Diwali' },
  };
  await fakeDb.collection('orders').insertOne(order);
  const oid = (order as any)._id.toString();
  assert.equal((await getPassportsForOrder(oid)).length, 0);

  assert.ok((await changeOrderStatus({ orderId: oid, status: 'Confirmed', actor: asActor(artisan) })).ok);
  let ps = await getPassportsForOrder(oid);
  assert.equal(ps.length, 2);
  assert.notEqual(ps[0].code, ps[1].code);
  assert.deepEqual(ps.map((p) => p.unit), [1, 2]);
  assert.equal(ps[0].gift?.message, 'Happy Diwali');
  assert.ok(ps.every(isPassportAuthentic));

  // Calling again never duplicates
  await issuePassportsForOrder(await fakeDb.collection('orders').findOne({ _id: new ObjectId(oid) }));
  assert.equal((await getPassportsForOrder(oid)).length, 2);

  // Tampering with a stored passport breaks its signature
  assert.equal(isPassportAuthentic({ ...ps[0], productName: 'Something else' }), false);
  assert.equal(isPassportAuthentic({ ...ps[0], artisanId: id(stranger) }), false);

  // A buyer can't push the order forward, but can cancel before shipping → passports revoked
  assert.equal((await changeOrderStatus({ orderId: oid, status: 'Shipped', actor: asActor(buyer) })).ok, false);
  assert.ok((await changeOrderStatus({ orderId: oid, status: 'Cancelled', actor: asActor(buyer) })).ok);
  ps = await getPassportsForOrder(oid);
  assert.ok(ps.every((p) => p.status === 'revoked'));
});

test('making-of photos: new uploads saved, other products\' photos ignored, limit enforced', async () => {
  const other = await saveMedia({ kind: 'process', ownerId: id(stranger), productId: new ObjectId().toString(), dataUri: PNG });
  assert.ok(other.ok);
  const res = await syncProcessPhotos({ productId: product._id.toString(), ownerId: id(artisan), photos: [PNG, (other as any).url] });
  assert.ok(res.ok);
  assert.equal((res as any).urls.length, 1); // the other product's photo was dropped
  const again = await syncProcessPhotos({ productId: product._id.toString(), ownerId: id(artisan), photos: [(res as any).urls[0]] });
  assert.deepEqual((again as any).urls, (res as any).urls); // existing photo kept by URL
  assert.equal((await syncProcessPhotos({ productId: product._id.toString(), ownerId: id(artisan), photos: [PNG, PNG, PNG, PNG] })).ok, false);
  assert.equal((await syncProcessPhotos({ productId: product._id.toString(), ownerId: id(artisan), photos: ['data:image/svg+xml;base64,PHN2Zz4='] })).ok, false);
});
