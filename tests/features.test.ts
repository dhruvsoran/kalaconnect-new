// Unit tests for the pure rules behind Kala Passport, commissions, voice
// listing uploads and gifting enquiries. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newPassportCode, normalizePassportCode, isPassportCode, signPassport, verifyPassportSignature,
} from '../src/lib/passport-core';
import { parseVideoUrl, videoEmbedUrl, cleanCraft } from '../src/lib/craft';
import { checkImageDataUri, checkAudioDataUri, mediaIdFromUrl } from '../src/lib/media-core';
import { nextCommissionStatus, commissionStatusForOrder, parseNeededBy } from '../src/lib/commission-rules';
import { parseGiftingEnquiry } from '../src/lib/gifting';

// --- Kala Passport ---------------------------------------------------------

test('passport codes are well-formed and unique', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 2000; i++) {
    const c = newPassportCode();
    assert.ok(isPassportCode(c), c);
    assert.ok(!/[ILOU]/.test(c.slice(3)), `ambiguous letter in ${c}`);
    seen.add(c);
  }
  assert.equal(seen.size, 2000);
});

test('typed codes are normalised', () => {
  assert.equal(normalizePassportCode('kc 7q2m x9tb 4hra'), 'KC-7Q2M-X9TB-4HRA');
  assert.equal(normalizePassportCode('7Q2M-X9TB-4HRA'), 'KC-7Q2M-X9TB-4HRA');
  assert.equal(normalizePassportCode('KC-OQ2M-X9TB-4HRA'), 'KC-0Q2M-X9TB-4HRA'); // O → 0
  assert.equal(normalizePassportCode('KC-7Q2M-X9TB'), null);
  assert.equal(normalizePassportCode('<script>'), null);
  assert.equal(normalizePassportCode(42), null);
});

test('passport signature detects any change', () => {
  const f = { code: 'KC-7Q2M-X9TB-4HRA', orderRef: '64b7f0c2a1b2c3d4e5f60718', itemIndex: 0, unit: 1, artisanId: 'a1', productName: 'Madhubani Fish', issuedAt: new Date('2026-12-01T10:00:00Z') };
  const sig = signPassport(f, 'secret-1');
  assert.ok(verifyPassportSignature(f, sig, 'secret-1'));
  assert.ok(!verifyPassportSignature(f, sig, 'secret-2'));
  assert.ok(!verifyPassportSignature({ ...f, productName: 'Madhubani Fish (copy)' }, sig, 'secret-1'));
  assert.ok(!verifyPassportSignature({ ...f, artisanId: 'a2' }, sig, 'secret-1'));
  assert.ok(!verifyPassportSignature({ ...f, unit: 2 }, sig, 'secret-1'));
  assert.ok(!verifyPassportSignature(f, 'not-hex', 'secret-1'));
  assert.ok(!verifyPassportSignature(f, undefined, 'secret-1'));
});

// --- Making-of video links -------------------------------------------------

test('only YouTube and Instagram links are accepted and rebuilt', () => {
  assert.deepEqual(parseVideoUrl('https://youtu.be/DGz1nMWpJz0'), { provider: 'youtube', id: 'DGz1nMWpJz0', url: 'https://www.youtube.com/watch?v=DGz1nMWpJz0' });
  assert.equal(parseVideoUrl('https://www.youtube.com/watch?v=DGz1nMWpJz0&t=30')?.id, 'DGz1nMWpJz0');
  assert.equal(parseVideoUrl('youtube.com/shorts/DGz1nMWpJz0')?.id, 'DGz1nMWpJz0');
  assert.equal(parseVideoUrl('https://m.youtube.com/watch?v=DGz1nMWpJz0')?.id, 'DGz1nMWpJz0');
  assert.equal(parseVideoUrl('https://www.instagram.com/reel/C1a2B3c4D5e/?igsh=x')?.url, 'https://www.instagram.com/reel/C1a2B3c4D5e/');
  // Rejected
  assert.equal(parseVideoUrl('javascript:alert(1)'), null);
  assert.equal(parseVideoUrl('https://evil.com/watch?v=DGz1nMWpJz0'), null);
  assert.equal(parseVideoUrl('https://youtube.com.evil.com/watch?v=DGz1nMWpJz0'), null);
  assert.equal(parseVideoUrl('https://user:pw@youtube.com/watch?v=DGz1nMWpJz0'), null);
  assert.equal(parseVideoUrl('https://youtube.com/watch?v=short'), null);
  assert.equal(parseVideoUrl('https://youtube.com/watch?v="><script>x'), null);
  assert.equal(videoEmbedUrl(parseVideoUrl('https://youtu.be/DGz1nMWpJz0')), 'https://www.youtube-nocookie.com/embed/DGz1nMWpJz0?rel=0&modestbranding=1');
  assert.equal(videoEmbedUrl(parseVideoUrl('https://www.instagram.com/reel/C1a2B3c4D5e/')), null);
});

test('craft details are cleaned and capped', () => {
  const c = cleanCraft({ heritage: '<b>Mithila</b>\n Bihar', materials: 'x'.repeat(500), extra: 'ignored', technique: 7 });
  assert.equal(c.heritage, 'bMithila/b Bihar');
  assert.equal(c.materials.length, 200);
  assert.equal(c.technique, '');
  assert.ok(!('extra' in c));
});

// --- Uploads ---------------------------------------------------------------

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a5c50000000049454e44ae426082', 'hex');
const JPEG_HEAD = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1]);

test('image uploads must really be JPG/PNG/WebP and within size', () => {
  assert.ok(checkImageDataUri(`data:image/png;base64,${PNG.toString('base64')}`, 100_000).ok);
  assert.ok(checkImageDataUri(`data:image/jpeg;base64,${JPEG_HEAD.toString('base64')}`, 100_000).ok);
  // Declared type doesn't match the bytes
  assert.ok(!checkImageDataUri(`data:image/jpeg;base64,${PNG.toString('base64')}`, 100_000).ok);
  // SVG / HTML disguised as an image
  assert.ok(!checkImageDataUri(`data:image/svg+xml;base64,${Buffer.from('<svg onload=alert(1)>').toString('base64')}`, 100_000).ok);
  assert.ok(!checkImageDataUri(`data:image/png;base64,${Buffer.from('<html><script>alert(1)</script>').toString('base64')}`, 100_000).ok);
  // Too big
  assert.ok(!checkImageDataUri(`data:image/png;base64,${Buffer.concat([PNG, Buffer.alloc(5000)]).toString('base64')}`, 1000).ok);
  assert.ok(!checkImageDataUri('https://example.com/a.png', 1000).ok);
});

test('media ids are only taken from our own URLs', () => {
  assert.equal(mediaIdFromUrl('/api/images/media/64b7f0c2a1b2c3d4e5f60718'), '64b7f0c2a1b2c3d4e5f60718');
  assert.equal(mediaIdFromUrl('/api/images/media/../../etc'), null);
  assert.equal(mediaIdFromUrl('https://evil.com/api/images/media/64b7f0c2a1b2c3d4e5f60718'), null);
  assert.equal(mediaIdFromUrl({}), null);
});

test('voice notes: allowed formats and size', () => {
  const audio = Buffer.alloc(5000, 1).toString('base64');
  assert.equal((checkAudioDataUri(`data:audio/webm;codecs=opus;base64,${audio}`) as any).mime, 'audio/webm');
  assert.equal((checkAudioDataUri(`data:audio/x-m4a;base64,${audio}`) as any).mime, 'audio/mp4');
  assert.ok(!checkAudioDataUri(`data:video/mp4;base64,${audio}`).ok);
  assert.ok(!checkAudioDataUri(`data:audio/x-evil;base64,${audio}`).ok);
  assert.ok(!checkAudioDataUri('data:audio/webm;base64,AAAA').ok); // too short
  assert.ok(!checkAudioDataUri(`data:audio/webm;base64,${Buffer.alloc(3.2 * 1024 * 1024).toString('base64')}`).ok);
});

// --- Commissions -----------------------------------------------------------

test('commission transitions: who may do what', () => {
  // Artisan quotes, buyer accepts
  assert.equal(nextCommissionStatus('Requested', 'quote', 'artisan'), 'Quoted');
  assert.equal(nextCommissionStatus('Quoted', 'quote', 'artisan'), 'Quoted');
  assert.equal(nextCommissionStatus('Quoted', 'accept', 'buyer'), 'InProgress');
  assert.equal(nextCommissionStatus('InProgress', 'ready', 'artisan'), 'Ready');
  // Not allowed
  assert.equal(nextCommissionStatus('Requested', 'quote', 'buyer'), null);
  assert.equal(nextCommissionStatus('Requested', 'accept', 'buyer'), null); // nothing to accept yet
  assert.equal(nextCommissionStatus('Quoted', 'accept', 'artisan'), null); // artisan can't accept own quote
  assert.equal(nextCommissionStatus('Quoted', 'accept', 'admin'), null);
  assert.equal(nextCommissionStatus('Quoted', 'quote', 'admin'), null);
  assert.equal(nextCommissionStatus('InProgress', 'cancel', 'buyer'), null); // cancel the order instead
  assert.equal(nextCommissionStatus('InProgress', 'decline', 'artisan'), null);
  assert.equal(nextCommissionStatus('Ready', 'ready', 'artisan'), null);
  assert.equal(nextCommissionStatus('Requested', 'ready', 'artisan'), null);
  assert.equal(nextCommissionStatus('Requested', '$set', 'artisan'), null);
  assert.equal(nextCommissionStatus('Hacked', 'quote', 'artisan'), null);
  // Messages only while open
  assert.equal(nextCommissionStatus('InProgress', 'message', 'buyer'), 'InProgress');
  assert.equal(nextCommissionStatus('Completed', 'message', 'buyer'), null);
  assert.equal(nextCommissionStatus('Declined', 'message', 'artisan'), null);
  // Cancel / decline
  assert.equal(nextCommissionStatus('Quoted', 'cancel', 'buyer'), 'Cancelled');
  assert.equal(nextCommissionStatus('Requested', 'cancel', 'admin'), 'Cancelled');
  assert.equal(nextCommissionStatus('Requested', 'cancel', 'artisan'), null);
  assert.equal(nextCommissionStatus('Quoted', 'decline', 'artisan'), 'Declined');
});

test('commission follows its order', () => {
  assert.equal(commissionStatusForOrder('InProgress', 'Delivered'), 'Completed');
  assert.equal(commissionStatusForOrder('Ready', 'Cancelled'), 'Cancelled');
  assert.equal(commissionStatusForOrder('Ready', 'Shipped'), null);
  assert.equal(commissionStatusForOrder('Completed', 'Cancelled'), null);
  assert.equal(commissionStatusForOrder('Quoted', 'Delivered'), null);
});

test('needed-by date must be 3–365 days ahead', () => {
  const now = new Date('2026-12-24T06:00:00Z');
  assert.deepEqual(parseNeededBy('', now), { ok: true, date: null });
  assert.ok(parseNeededBy('2027-01-10', now).ok);
  assert.ok(!parseNeededBy('2026-12-24', now).ok);
  assert.ok(!parseNeededBy('2028-06-01', now).ok);
  assert.ok(!parseNeededBy('10/01/2027', now).ok);
  assert.ok(!parseNeededBy({ $gt: '' }, now).ok);
});

// --- Gifting ---------------------------------------------------------------

test('gifting enquiry validation', () => {
  const now = new Date('2026-12-24T06:00:00Z');
  const good = { name: 'Asha Rao', email: 'ASHA@Example.com', phone: '+91 98765 43210', occasion: 'Wedding', quantity: '150', budgetPerPiece: '₹1,200', neededBy: '2027-02-14', message: 'Return gifts' };
  const r = parseGiftingEnquiry(good, now);
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.data.email, 'asha@example.com');
    assert.equal(r.data.phone, '+919876543210');
    assert.equal(r.data.quantity, 150);
    assert.equal(r.data.budgetPerPiece, 1200);
  }
  assert.ok(!parseGiftingEnquiry({ ...good, quantity: 5 }, now).ok);
  assert.ok(!parseGiftingEnquiry({ ...good, occasion: 'Birthday<script>' }, now).ok);
  assert.ok(!parseGiftingEnquiry({ ...good, email: 'not-an-email' }, now).ok);
  assert.ok(!parseGiftingEnquiry({ ...good, phone: '12345' }, now).ok);
  assert.ok(!parseGiftingEnquiry({ ...good, neededBy: '2020-01-01' }, now).ok);
  assert.ok(!parseGiftingEnquiry({ ...good, budgetPerPiece: 50 }, now).ok);
  const xss = parseGiftingEnquiry({ ...good, name: '<img src=x onerror=alert(1)>Asha' }, now);
  assert.ok(xss.ok && !xss.data.name.includes('<'));
});
