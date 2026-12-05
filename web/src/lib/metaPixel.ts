/**
 * Meta Pixel helpers (browser). The Pixel loads once one is connected (in the
 * owner app, or NEXT_PUBLIC_META_PIXEL_ID), and never on customer review
 * pages, staff portals or partner pages.
 */

declare global {
  interface Window {
    fbq?: ((...args: unknown[]) => void) & { callMethod?: unknown; queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown };
    _fbq?: unknown;
  }
}

/** Built-in Pixel ID, if set at build time. Otherwise the trackers fetch it at runtime. */
export const META_PIXEL_ID = (process.env.NEXT_PUBLIC_META_PIXEL_ID || '').trim();

/** Paths where neither the Pixel nor visit tracking run (customer funnels, staff, partners). */
const EXCLUDED = ['/f/', '/admin', '/sales', '/partners', '/demo/', '/api/'];

export function isMarketingTrackedPath(path: string): boolean {
  return !EXCLUDED.some((prefix) => path === prefix.replace(/\/$/, '') || path.startsWith(prefix));
}

type PixelEvent = 'Lead' | 'CompleteRegistration' | 'InitiateCheckout' | 'Purchase' | 'Contact';

/** Fire a standard Pixel event. eventId lets Meta match it with the server event. */
export function pixelTrack(event: PixelEvent, params: Record<string, unknown> = {}, eventId?: string): void {
  try {
    if (typeof window === 'undefined' || typeof window.fbq !== 'function') return;
    if (eventId) window.fbq('track', event, params, { eventID: eventId });
    else window.fbq('track', event, params);
  } catch {
    // Tracking must never break the page.
  }
}
