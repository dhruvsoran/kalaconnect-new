'use client';

import { useEffect, useState } from 'react';

/**
 * Read the URL query string after mount.
 *
 * `useSearchParams()` forces a static page to render only a Suspense fallback
 * on the server and swap in the real UI after hydration (slow LCP + layout
 * shift). Pages that only need the query for effects (prefill, toasts,
 * redirects) can use this instead and stay fully server-rendered.
 */
export function useQueryParams(): URLSearchParams {
  const [params, setParams] = useState<URLSearchParams>(() => new URLSearchParams());
  useEffect(() => {
    setParams(new URLSearchParams(window.location.search));
  }, []);
  return params;
}
