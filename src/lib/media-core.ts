// Upload checks for extra images (making-of photos, commission references and
// progress photos). Pure so it can be unit-tested. Stricter than product
// images: only JPEG/PNG/WebP, and the bytes must really be that format.

export const MEDIA_ROUTE_PREFIX = '/api/images/media/';
export const MEDIA_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type MediaMime = (typeof MEDIA_MIME)[number];

const DATA_URI_RE = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;

function sniff(bytes: Uint8Array): MediaMime | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const webp = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
  if (riff === 'RIFF' && webp === 'WEBP') return 'image/webp';
  return null;
}

export type MediaCheck = { ok: true; mime: MediaMime; bytes: Buffer } | { ok: false; error: string };

export function checkImageDataUri(value: unknown, maxBytes: number): MediaCheck {
  if (typeof value !== 'string' || !value.startsWith('data:')) return { ok: false, error: 'Please upload a photo.' };
  // Base64 is ~4/3 of the decoded size; reject obviously oversized strings before decoding
  if (value.length > Math.ceil(maxBytes * 1.4) + 64) return { ok: false, error: `Photo is too large (max ${Math.round(maxBytes / 1024)} KB).` };
  const m = DATA_URI_RE.exec(value.replace(/\s/g, ''));
  if (!m) return { ok: false, error: 'Use a JPG, PNG or WebP photo.' };
  let bytes: Buffer;
  try {
    bytes = Buffer.from(m[2], 'base64');
  } catch {
    return { ok: false, error: 'That photo could not be read.' };
  }
  if (bytes.length === 0) return { ok: false, error: 'That photo could not be read.' };
  if (bytes.length > maxBytes) return { ok: false, error: `Photo is too large (max ${Math.round(maxBytes / 1024)} KB).` };
  const real = sniff(bytes);
  if (!real || real !== m[1]) return { ok: false, error: 'That file is not a real JPG, PNG or WebP photo.' };
  return { ok: true, mime: real, bytes };
}

export function mediaUrl(id: string): string {
  return `${MEDIA_ROUTE_PREFIX}${id}`;
}

/** Media id from one of our URLs, or null. */
export function mediaIdFromUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.startsWith(MEDIA_ROUTE_PREFIX)) return null;
  const id = value.slice(MEDIA_ROUTE_PREFIX.length).split('?')[0];
  return /^[a-f0-9]{24}$/.test(id) ? id : null;
}

// --- Audio for voice listings ---------------------------------------------

export const AUDIO_MIME = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/aac', 'audio/m4a', 'audio/x-m4a', 'audio/opus'] as const;
export const MAX_AUDIO_BYTES = 3 * 1024 * 1024;

export type AudioCheck = { ok: true; mime: string; base64: string; bytes: number } | { ok: false; error: string };

export function checkAudioDataUri(value: unknown): AudioCheck {
  if (typeof value !== 'string' || !value.startsWith('data:audio/')) return { ok: false, error: 'Please record or upload a voice note.' };
  if (value.length > Math.ceil(MAX_AUDIO_BYTES * 1.4) + 128) return { ok: false, error: 'Voice note is too long. Keep it under about 1 minute.' };
  const m = /^data:(audio\/[a-z0-9.+-]+)(?:;[a-z0-9=._-]+)*;base64,([A-Za-z0-9+/=]+)$/i.exec(value);
  if (!m) return { ok: false, error: 'Unsupported audio format.' };
  let mime = m[1].toLowerCase();
  if (mime === 'audio/x-m4a' || mime === 'audio/m4a') mime = 'audio/mp4';
  if (mime === 'audio/x-wav') mime = 'audio/wav';
  if (mime === 'audio/mp3') mime = 'audio/mpeg';
  if (!(AUDIO_MIME as readonly string[]).includes(mime)) return { ok: false, error: 'Unsupported audio format. Use a voice recording, MP3, M4A, OGG or WAV.' };
  const bytes = Math.floor((m[2].length * 3) / 4);
  if (bytes < 1000) return { ok: false, error: 'That recording is too short.' };
  if (bytes > MAX_AUDIO_BYTES) return { ok: false, error: 'Voice note is too long. Keep it under about 1 minute.' };
  return { ok: true, mime, base64: m[2], bytes };
}
