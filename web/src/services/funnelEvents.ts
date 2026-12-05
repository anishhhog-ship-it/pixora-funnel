/**
 * Rules for public review-page events. No database or request objects here,
 * so they can be tested on their own. The route at /api/analytics/event uses
 * them before anything is saved.
 */

/** Events the public review pages may send, and the extra details each may carry. */
export const FUNNEL_EVENTS = {
  funnel_loaded: [],
  rating_selected: ['rating'],
  topic_selected: ['topic'],
  google_clicked: ['rating', 'copied'],
  negative_feedback_intercepted: [],
  negative_feedback_resolved: ['rating'],
  menu_view: [],
  menu_saved: ['mode'],
  thank_you_view: [],
} as const satisfies Record<string, readonly string[]>;

export type FunnelEventType = keyof typeof FUNNEL_EVENTS;

export interface FunnelEvent {
  type: FunnelEventType;
  slug: string;
  details: Record<string, string | number | boolean>;
}

export function parseFunnelEvent(raw: unknown): FunnelEvent | null {
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const type = body.type;
  if (typeof type !== 'string' || !Object.prototype.hasOwnProperty.call(FUNNEL_EVENTS, type)) return null;
  const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
  if (!/^[a-z0-9][a-z0-9-]{0,119}$/.test(slug)) return null;

  const details: FunnelEvent['details'] = {};
  for (const key of FUNNEL_EVENTS[type as FunnelEventType] as readonly string[]) {
    const value = body[key];
    if (key === 'rating') {
      const n = Number(value);
      if (Number.isInteger(n) && n >= 1 && n <= 5) details.rating = n;
    } else if (key === 'copied') {
      if (typeof value === 'boolean') details.copied = value;
    } else if (typeof value === 'string' && value.trim()) {
      details[key] = value.replace(/\s+/g, ' ').trim().slice(0, 60);
    }
  }
  return { type: type as FunnelEventType, slug, details };
}

/** Link previews from Meta, WhatsApp and search engines must not count as visits. */
export function isAutomatedVisitor(userAgent: string | null): boolean {
  if (!userAgent || userAgent.length < 20) return true;
  return /bot|crawl|spider|slurp|facebookexternalhit|facebookcatalog|meta-externalagent|whatsapp|telegram|preview|headless|lighthouse|curl|wget|python|node-fetch|axios/i.test(userAgent);
}

export function deviceType(userAgent: string): 'mobile' | 'tablet' | 'desktop' {
  if (/ipad|tablet|kindle|silk/i.test(userAgent)) return 'tablet';
  return /mobi|android|iphone|ipod/i.test(userAgent) ? 'mobile' : 'desktop';
}

export function browserName(userAgent: string): string {
  if (/FBAN|FBAV|Instagram/i.test(userAgent)) return /Instagram/i.test(userAgent) ? 'Instagram' : 'Facebook';
  if (/Edg\//.test(userAgent)) return 'Edge';
  if (/SamsungBrowser/.test(userAgent)) return 'Samsung Internet';
  if (/CriOS|Chrome\//.test(userAgent)) return 'Chrome';
  if (/FxiOS|Firefox\//.test(userAgent)) return 'Firefox';
  if (/Safari\//.test(userAgent)) return 'Safari';
  return 'Other';
}

/** One page open counts as one scan per visitor, however often they reload. */
export const SCAN_REPEAT_WINDOW_MS = 30 * 60 * 1000;
/** Most events one visitor can add to one business in ten minutes. */
export const VISITOR_EVENT_LIMIT = { count: 40, windowMs: 10 * 60 * 1000 };
