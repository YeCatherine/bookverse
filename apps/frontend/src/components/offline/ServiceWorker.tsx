'use client';
import { useEffect } from 'react';

/**
 * Registers the service worker in production builds. The dev server
 * rebuilds files constantly, so a worker there would serve stale code.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Offline reading is an extra: the site works without the worker.
    });
  }, []);
  return null;
}
