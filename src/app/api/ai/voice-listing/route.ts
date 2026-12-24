import { NextResponse } from 'next/server';
import { getRequester } from '@/lib/auth-server';
import { checkRateLimit } from '@/lib/rate-limit';
import { checkAudioDataUri } from '@/lib/media-core';
import { validateImageInput } from '@/lib/product-images';
import { normalizeCategory } from '@/lib/categories';
import { cleanCraft } from '@/lib/craft';
import { sanitizeInput, sanitizeMultiline } from '@/lib/validation';
import { generateVoiceListing } from '@/ai/flows/voice-listing';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_BODY = 4.4 * 1024 * 1024; // ~3 MB audio + a compressed photo, as base64

export async function POST(req: Request) {
  const user = await getRequester(req);
  if (!user || (user.role !== 'artisan' && user.role !== 'admin')) {
    return NextResponse.json({ error: 'Only artisans can create listings.' }, { status: 403 });
  }
  const len = Number(req.headers.get('content-length') || 0);
  if (len > MAX_BODY) return NextResponse.json({ error: 'Recording is too long. Keep it under about 1 minute.' }, { status: 413 });

  const uid = user._id.toString();
  // AI calls cost money: short burst limit plus a daily cap per artisan
  const burst = await checkRateLimit(`ai:voice:${uid}`, 6, 600);
  const daily = await checkRateLimit(`ai:voice:day:${uid}`, 30, 24 * 60 * 60);
  if (!burst.success || !daily.success) {
    return NextResponse.json({ error: 'Voice listing limit reached. Please try again later.' }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid request' }, { status: 400 });

  const audio = checkAudioDataUri(body.audio);
  if (!audio.ok) return NextResponse.json({ error: audio.error }, { status: 400 });

  let imageDataUri: string | undefined;
  if (typeof body.image === 'string' && body.image.startsWith('data:')) {
    const img = validateImageInput(body.image);
    if (!img.ok) return NextResponse.json({ error: img.error }, { status: 400 });
    imageDataUri = img.value;
  }

  try {
    const out = await generateVoiceListing({ audioDataUri: `data:${audio.mime};base64,${audio.base64}`, imageDataUri });
    // Model output is treated like user input: cleaned and length-limited
    const craft = cleanCraft({
      heritage: out.heritage, technique: out.technique, materials: out.materials,
      dimensions: out.dimensions, origin: out.origin,
    });
    const price = Number.isFinite(out.price) && out.price > 0 && out.price <= 10_000_000 ? Math.round(out.price) : 0;
    return NextResponse.json({
      data: {
        nameEn: sanitizeInput(out.nameEn || '', 150),
        nameHi: sanitizeInput(out.nameHi || '', 150),
        descriptionEn: sanitizeMultiline(out.descriptionEn || '', 5000),
        descriptionHi: sanitizeMultiline(out.descriptionHi || '', 5000),
        category: normalizeCategory(out.category),
        craft,
        price,
        transcript: sanitizeMultiline(out.transcript || '', 1200),
      },
    });
  } catch (e) {
    console.error('[voice-listing] failed', e);
    return NextResponse.json({ error: 'Could not understand the recording. Please try again, speaking clearly.' }, { status: 502 });
  }
}
