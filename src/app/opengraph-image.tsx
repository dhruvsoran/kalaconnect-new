import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// PNG social preview. WhatsApp, Facebook, LinkedIn and X don't render SVG
// og:images, so shared links previously showed no picture at all.
export const alt = 'कलाConnect — Indian Art Marketplace';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function OpengraphImage() {
  // The default OG font has no Devanagari, so "कला" would render as boxes.
  // Noto Serif Devanagari (SIL Open Font License) is bundled for the brand name.
  const dir = join(process.cwd(), 'src/app/fonts');
  const [devanagari, latinBold, latinRegular] = await Promise.all([
    readFile(join(dir, 'NotoSerifDevanagari-Bold.ttf')),
    readFile(join(dir, 'NotoSerif-Bold-latin.ttf')), // Latin subset, SIL OFL
    readFile(join(dir, 'NotoSerif-Regular-latin.ttf')),
  ]);
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: '80px',
          background: 'linear-gradient(120deg, #1B2150 0%, #26306B 35%, #B4411A 72%, #D4A017 100%)',
          color: 'white',
          fontFamily: 'Noto Serif, Noto Serif Devanagari',
        }}
      >
        <div style={{ fontSize: 34, opacity: 0.85, letterSpacing: 6, textTransform: 'uppercase' }}>
          Indian Art Marketplace
        </div>
        <div style={{ fontSize: 120, fontWeight: 700, marginTop: 12, lineHeight: 1 }}>कलाConnect</div>
        <div style={{ fontSize: 40, marginTop: 28, maxWidth: 900, lineHeight: 1.3, opacity: 0.95 }}>
          Handcrafted paintings, textiles and sculptures — straight from Indian artisans.
        </div>
        <div style={{ display: 'flex', gap: 24, marginTop: 48, fontSize: 28, opacity: 0.9 }}>
          <span>Cash on Delivery</span>
          <span>·</span>
          <span>Pan-India Delivery</span>
          <span>·</span>
          <span>100% Handmade</span>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: 'Noto Serif', data: latinRegular, weight: 400, style: 'normal' },
        { name: 'Noto Serif', data: latinBold, weight: 700, style: 'normal' },
        { name: 'Noto Serif Devanagari', data: devanagari, weight: 700, style: 'normal' },
      ],
    }
  );
}
