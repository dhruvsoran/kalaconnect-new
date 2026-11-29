import Image from 'next/image';

const heroImages = [
  { src: 'https://m.media-amazon.com/images/I/910AD6dqhXL.jpg', alt: 'Traditional Indian painting' },
  { src: 'https://5.imimg.com/data5/SELLER/Default/2023/2/KH/VP/WT/9107407/digital-art-wall-painting-for-home-nature-landscape-forest-painting.jpg', alt: 'Landscape painting' },
  { src: 'https://5.imimg.com/data5/SELLER/Default/2023/2/SD/UG/OS/9107407/abstract-wall-painting-for-home-city-by-the-lake.jpg', alt: 'Abstract art' },
];

/**
 * Hero background slideshow in pure CSS: stacked images cross-fade with an
 * opacity animation (GPU-composited). Replaces embla + autoplay, which ran
 * JavaScript and forced layout every few seconds.
 */
export function HeroCarousel() {
  return (
    <div className="absolute inset-0 -z-10" aria-hidden="true">
      {heroImages.map((image, index) => (
        <div
          key={index}
          className={index === 0 ? 'hero-slide hero-slide-first absolute inset-0' : 'hero-slide absolute inset-0'}
          style={{ animationDelay: `${index * 5}s` }}
        >
          <Image
            src={image.src}
            alt=""
            fill
            className="object-cover ken-burns"
            priority={index === 0}
            loading={index === 0 ? undefined : 'lazy'}
            fetchPriority={index === 0 ? 'high' : 'low'}
            sizes="100vw"
            quality={55}
          />
        </div>
      ))}
      <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/40 to-black/70" />
    </div>
  );
}
