'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { META_PIXEL_ID, isMarketingTrackedPath } from '@/lib/metaPixel';

const VISIT_KEY = 'px_visit_sent';
const PIXEL_KEY = 'px_pixel_id';

/** The Pixel ID: built in, or fetched once per browser session from /api/track/config. */
async function resolvePixelId(): Promise<string> {
  if (META_PIXEL_ID) return META_PIXEL_ID;
  try {
    const saved = sessionStorage.getItem(PIXEL_KEY);
    if (saved !== null) return saved;
  } catch { /* storage blocked */ }
  const res = await fetch('/api/track/config', { credentials: 'omit' }).catch(() => null);
  const json = res && res.ok ? await res.json().catch(() => null) : null;
  const id = typeof json?.pixelId === 'string' && /^\d{5,25}$/.test(json.pixelId) ? json.pixelId : '';
  try { sessionStorage.setItem(PIXEL_KEY, id); } catch { /* storage blocked */ }
  return id;
}
const AD_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'campaign_id', 'adset_id', 'ad_id', 'fbclid', 'gclid', 'partner'];

function loadPixel(id: string) {
  if (typeof window === 'undefined' || window.fbq) return;
  /* Meta's standard Pixel loader, written out without the minified snippet. */
  const fbq = function (...args: unknown[]) {
    const self = fbq as unknown as { callMethod?: (...a: unknown[]) => void; queue: unknown[] };
    if (self.callMethod) self.callMethod(...args);
    else self.queue.push(args);
  } as unknown as NonNullable<Window['fbq']>;
  Object.assign(fbq, { push: fbq, loaded: true, version: '2.0', queue: [] as unknown[] });
  window.fbq = fbq;
  if (!window._fbq) window._fbq = fbq;
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://connect.facebook.net/en_US/fbevents.js';
  document.head.appendChild(script);
  window.fbq('init', id);
}

/**
 * Records website visits (with Meta ad parameters) for the owner app and
 * loads the Meta Pixel once one is connected (owner app or hosting settings). Skips customer review pages,
 * staff portals and partner pages. Renders nothing.
 */
export default function MarketingTrackers() {
  const pathname = usePathname() || '/';
  const lastPixelPath = useRef<string | null>(null);

  useEffect(() => {
    if (!isMarketingTrackedPath(pathname)) return;

    // Pixel: load once, then one PageView per page.
    void resolvePixelId().then((id) => {
      if (!id) return;
      loadPixel(id);
      if (lastPixelPath.current !== pathname) {
        lastPixelPath.current = pathname;
        window.fbq?.('track', 'PageView');
      }
    });

    // Visit: once per browser session, or again when a new ad link is opened.
    if (pathname.startsWith('/dashboard')) return;
    const search = new URLSearchParams(window.location.search);
    const params: Record<string, string> = {};
    for (const key of AD_KEYS) {
      const value = search.get(key);
      if (value) params[key] = value.slice(0, 150);
    }
    const signature = JSON.stringify(params);
    let sent: string | null = null;
    try { sent = sessionStorage.getItem(VISIT_KEY); } catch { /* storage blocked */ }
    if (sent !== null && (sent === signature || Object.keys(params).length === 0)) return;
    try { sessionStorage.setItem(VISIT_KEY, signature); } catch { /* storage blocked */ }

    void fetch('/api/track/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      keepalive: true,
      body: JSON.stringify({ path: pathname, referrer: document.referrer || null, params }),
    }).catch(() => undefined);
  }, [pathname]);

  return null;
}
