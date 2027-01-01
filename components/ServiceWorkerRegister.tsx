'use client';

import { useEffect } from 'react';

/** Registers the PWA service worker after hydration (no inline script in layout). */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // PWA is an enhancement; ignore registration failures (e.g. unsupported browser)
      });
    }
  }, []);

  return null;
}
