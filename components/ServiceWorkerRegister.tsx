'use client';

import { useEffect } from 'react';

/**
 * Registers the PWA service worker after hydration (no inline script in layout).
 * Production only: in dev the stylesheet and chunk URLs are reused across edits,
 * so a cache-first worker would serve yesterday's CSS for today's markup.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // PWA is an enhancement; ignore registration failures (e.g. unsupported browser)
      });
    }
  }, []);

  return null;
}
