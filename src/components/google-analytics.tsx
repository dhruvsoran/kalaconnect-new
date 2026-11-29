'use client';

import { useEffect } from 'react';

const GA_ID = 'G-69SMPF6Z3D';

/**
 * Google Analytics, loaded after the page is usable.
 *
 * gtag.js is ~180 KB and took ~350 ms of main-thread time during page load,
 * which showed up directly in Total Blocking Time. The consent defaults and
 * the queue are set up immediately (so nothing is lost), but the library
 * itself is fetched on the visitor's first interaction, or after 6 seconds
 * of idle time, whichever comes first.
 */
export function GoogleAnalytics() {
  useEffect(() => {
    const w = window as any;
    w.dataLayer = w.dataLayer || [];
    w.gtag = w.gtag || function gtag() { w.dataLayer.push(arguments); };
    if (!w.__kcGaInit) {
      w.__kcGaInit = true;
      // Default consent to denied BEFORE config; the cookie banner updates it
      w.gtag('consent', 'default', {
        ad_storage: 'denied',
        analytics_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
      });
      w.gtag('js', new Date());
      w.gtag('config', GA_ID, { page_path: window.location.pathname });
    }

    let loaded = false;
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;
    const load = () => {
      if (loaded) return;
      loaded = true;
      events.forEach((e) => window.removeEventListener(e, load));
      clearTimeout(timer);
      if (document.getElementById('gtag-js')) return;
      const s = document.createElement('script');
      s.id = 'gtag-js';
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
      document.head.appendChild(s);
    };
    events.forEach((e) => window.addEventListener(e, load, { once: true, passive: true }));
    const timer = window.setTimeout(load, 6000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, load));
      clearTimeout(timer);
    };
  }, []);

  return null;
}
