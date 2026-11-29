import { ImageResponse } from 'next/og';

// PNG social preview. WhatsApp, Facebook, LinkedIn and X don't render SVG
// og:images, so shared links previously showed no picture at all.
export const alt = 'KalaConnect — Indian Art Marketplace';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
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
        }}
      >
        <div style={{ fontSize: 34, opacity: 0.85, letterSpacing: 6, textTransform: 'uppercase' }}>
          Indian Art Marketplace
        </div>
        <div style={{ fontSize: 120, fontWeight: 800, marginTop: 12, lineHeight: 1 }}>KalaConnect</div>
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
    size
  );
}
