// "How it's made" details for a product: shared by the product form, the
// server-side validation and the product / passport pages. Pure — no server imports.

export type CraftDetails = {
  heritage: string;   // cultural tradition, e.g. "Mithila, Bihar"
  technique: string;  // e.g. "Natural dyes, nib-and-twig line work"
  materials: string;  // e.g. "Handmade paper, cow-dung wash, natural colours"
  dimensions: string; // e.g. "24 x 36 inches"
  origin: string;     // where it was made, e.g. "Madhubani, Bihar"
};

export const CRAFT_LIMITS: Record<keyof CraftDetails, number> = {
  heritage: 150,
  technique: 300,
  materials: 200,
  dimensions: 80,
  origin: 120,
};

export const EMPTY_CRAFT: CraftDetails = { heritage: '', technique: '', materials: '', dimensions: '', origin: '' };

function clean(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[<>]/g, '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function cleanCraft(input: unknown): CraftDetails {
  const src = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const out = { ...EMPTY_CRAFT };
  (Object.keys(CRAFT_LIMITS) as Array<keyof CraftDetails>).forEach((k) => {
    out[k] = clean(src[k], CRAFT_LIMITS[k]);
  });
  return out;
}

export function hasCraftDetails(c: Partial<CraftDetails> | null | undefined): boolean {
  return !!c && Object.values(c).some((v) => typeof v === 'string' && v.trim().length > 0);
}

// --- Making-of video links -------------------------------------------------
// Only links to YouTube and Instagram are accepted, rebuilt from the video id,
// so nothing the artisan pastes is ever used as-is in a link or an iframe.

export type VideoLink = { provider: 'youtube' | 'instagram'; id: string; url: string };

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const IG_ID = /^[A-Za-z0-9_-]{5,40}$/;

export function parseVideoUrl(input: unknown): VideoLink | null {
  if (typeof input !== 'string') return null;
  const value = input.trim();
  if (!value || value.length > 300) return null;
  let u: URL;
  try {
    u = new URL(value.startsWith('http') ? value : `https://${value}`);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password || (u.port && u.port !== '443' && u.port !== '80')) return null;
  const host = u.hostname.toLowerCase().replace(/^www\.|^m\./, '');
  const parts = u.pathname.split('/').filter(Boolean);

  let ytId: string | null = null;
  if (host === 'youtu.be') ytId = parts[0] || null;
  else if (host === 'youtube.com' || host === 'music.youtube.com') {
    if (parts[0] === 'watch') ytId = u.searchParams.get('v');
    else if (['shorts', 'embed', 'live', 'v'].includes(parts[0] || '')) ytId = parts[1] || null;
  }
  if (ytId) {
    return YT_ID.test(ytId) ? { provider: 'youtube', id: ytId, url: `https://www.youtube.com/watch?v=${ytId}` } : null;
  }

  if (host === 'instagram.com' && ['reel', 'reels', 'p', 'tv'].includes(parts[0] || '') && parts[1] && IG_ID.test(parts[1])) {
    const kind = parts[0] === 'p' ? 'p' : 'reel';
    return { provider: 'instagram', id: parts[1], url: `https://www.instagram.com/${kind}/${parts[1]}/` };
  }
  return null;
}

/** Privacy-friendly embed URL (no cookies until the visitor presses play). */
export function videoEmbedUrl(v: VideoLink | null): string | null {
  if (!v || v.provider !== 'youtube' || !YT_ID.test(v.id)) return null;
  return `https://www.youtube-nocookie.com/embed/${v.id}?rel=0&modestbranding=1`;
}
