'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

const GA_ID = 'G-69SMPF6Z3D';

// Update consent status with Google
function updateConsent(consent: boolean) {
  if (typeof window === 'undefined') return;
  
  const w = window as any;
  w.dataLayer = w.dataLayer || [];
  // gtag only understands real `arguments` objects, not plain arrays
  const gtag: (...args: any[]) => void = w.gtag || function () { w.dataLayer.push(arguments); };

  if (consent) {
    gtag('consent', 'update', {
      ad_storage: 'granted',
      analytics_storage: 'granted',
      ad_user_data: 'granted',
      ad_personalization: 'granted',
    });
  } else {
    gtag('consent', 'update', {
      ad_storage: 'denied',
      analytics_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
  }
}

export default function CookieConsent() {
  // Rendered on the server so it paints with the page (instead of popping in
  // a second later and becoming the page's "largest contentful paint").
  // Returning visitors never see it: an inline script in the layout adds
  // `cc-done` to <html> before paint, and CSS hides the banner.
  const [accepted, setAccepted] = useState<boolean | null>(null);
  const [showBanner, setShowBanner] = useState(true);

  useEffect(() => {
    const stored = typeof window !== 'undefined' ? localStorage.getItem('cookiesAccepted') : null;
    if (stored === 'true') {
      setAccepted(true);
      updateConsent(true);
    } else if (stored === 'false') {
      setAccepted(false);
      updateConsent(false);
    }
  }, []);

  const accept = () => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('cookiesAccepted', 'true');
    }
    setAccepted(true);
    setShowBanner(false);
    updateConsent(true);
  };
  
  const decline = () => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('cookiesAccepted', 'false');
    }
    setAccepted(false);
    setShowBanner(false);
    updateConsent(false);
  };

  if (!showBanner || accepted !== null) return null;

  return (
    <div
      id="cookie-consent"
      className="fixed inset-x-2 bottom-2 z-50 flex flex-col gap-2 rounded-lg border bg-card p-3 shadow-lg sm:inset-x-4 sm:bottom-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-4"
      role="dialog"
      aria-label="Cookie Consent"
      aria-describedby="cookie-consent-description"
    >
      <p className="text-xs sm:text-sm" id="cookie-consent-description">
        We use cookies for analytics and ads.{' '}
        <Link href="/privacy" className="underline hover:text-primary">Privacy</Link> ·{' '}
        <Link href="/cookies" className="underline hover:text-primary">Cookie Policy</Link>
      </p>
      <div className="flex gap-2 shrink-0 self-end sm:self-auto">
        <button
          type="button"
          onClick={decline}
          className="px-3 py-1.5 rounded border hover:bg-muted transition-colors text-sm"
        >
          Decline
        </button>
        <button
          type="button"
          onClick={accept}
          className="px-3 py-1.5 rounded bg-primary text-primary-foreground hover:bg-primary/90 transition-colors text-sm font-medium"
        >
          Accept
        </button>
      </div>
    </div>
  );
}
