'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Fades `.reveal` elements in as they scroll into view.
 *
 * Only elements that start *below* the fold are hidden (and they're off-screen
 * at that moment, so nothing flickers). Content above the fold is never
 * touched, so it paints immediately and doesn't depend on JavaScript.
 * Children of `[data-stagger]` get increasing delays for a cascade effect.
 */
export function ScrollReveal() {
  const pathname = usePathname();

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          el.classList.add('reveal-in');
          el.classList.remove('reveal-pending');
          observer.unobserve(el);
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    );

    // Wait a frame so the new page's DOM is in place after navigation
    const raf = requestAnimationFrame(() => {
      const fold = window.innerHeight;
      document.querySelectorAll<HTMLElement>('.reveal:not(.reveal-in)').forEach((el) => {
        if (el.getBoundingClientRect().top < fold * 0.92) return; // already visible
        const parent = el.parentElement;
        if (parent?.hasAttribute('data-stagger')) {
          const index = Array.prototype.indexOf.call(parent.children, el);
          el.style.setProperty('--reveal-delay', `${Math.min(index, 6) * 90}ms`);
        }
        el.classList.add('reveal-pending');
        observer.observe(el);
      });
    });

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [pathname]);

  return null;
}
