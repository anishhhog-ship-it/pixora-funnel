/**
 * Where a website visitor came from (pure helpers, no app imports).
 *
 * Meta ads are recognised by the URL parameters we ask the owner to add in
 * Ads Manager (utm_source=facebook&utm_medium=paid&...). A click with only
 * Meta's own `fbclid` is counted as "meta" (a Facebook/Instagram post or an
 * ad without our parameters), so paid traffic is never over-counted.
 */

export type TrafficSource = 'meta_ads' | 'meta' | 'google_ads' | 'google' | 'partner' | 'whatsapp' | 'other' | 'direct';

export const SOURCE_LABEL: Record<TrafficSource, string> = {
  meta_ads: 'Meta ads',
  meta: 'Facebook & Instagram',
  google_ads: 'Google ads',
  google: 'Google search',
  partner: 'Partners',
  whatsapp: 'WhatsApp',
  other: 'Other sites',
  direct: 'Direct',
};

/** Ad URL parameters to paste into Meta Ads Manager → Ad → Tracking → URL parameters. */
export const META_URL_PARAMETERS =
  'utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}&campaign_id={{campaign.id}}&adset_id={{adset.id}}&ad_id={{ad.id}}';

export interface VisitParams {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  utmTerm: string | null;
  metaCampaignId: string | null;
  metaAdsetId: string | null;
  metaAdId: string | null;
  fbclid: string | null;
  gclid: string | null;
  partner: string | null;
}

const MAX = 150;

function clean(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const v = value.replace(/[\u0000-\u001f]/g, '').trim();
  return v ? v.slice(0, MAX) : null;
}

/** Read the tracking parameters from a landing URL's query string (or a plain object). */
export function readVisitParams(input: URLSearchParams | Record<string, unknown> | null | undefined): VisitParams {
  const get = (key: string) => {
    if (!input) return null;
    if (input instanceof URLSearchParams) return clean(input.get(key));
    return clean((input as Record<string, unknown>)[key]);
  };
  return {
    utmSource: get('utm_source'),
    utmMedium: get('utm_medium'),
    utmCampaign: get('utm_campaign'),
    utmContent: get('utm_content'),
    utmTerm: get('utm_term'),
    metaCampaignId: get('campaign_id'),
    metaAdsetId: get('adset_id'),
    metaAdId: get('ad_id'),
    fbclid: get('fbclid'),
    gclid: get('gclid'),
    partner: get('partner'),
  };
}

/** True when the URL carries anything worth recording as a new visit source. */
export function hasCampaignParams(p: VisitParams): boolean {
  return Boolean(p.utmSource || p.utmCampaign || p.fbclid || p.gclid || p.metaAdId || p.metaCampaignId || p.partner);
}

const META_SOURCES = new Set(['facebook', 'fb', 'instagram', 'ig', 'meta', 'facebook_ads', 'fb_ads', 'ig_ads', 'audience_network', 'messenger']);
const PAID_MEDIUMS = new Set(['paid', 'cpc', 'ppc', 'ads', 'ad', 'paid_social', 'paidsocial', 'social_paid', 'cpm', 'display', 'paid-social']);

/** The referrer's host name, lower case, without "www.". Null for same-site or missing referrers. */
export function referrerHost(referrer: string | null | undefined, ownHost?: string | null): string | null {
  if (!referrer) return null;
  try {
    const host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, '');
    if (!host) return null;
    if (ownHost && host === ownHost.toLowerCase().replace(/^www\./, '')) return null;
    return host.slice(0, 120);
  } catch {
    return null;
  }
}

function isMetaHost(host: string): boolean {
  return /(^|\.)(facebook\.com|fb\.com|fb\.me|instagram\.com|messenger\.com|threads\.net)$/.test(host);
}

function isGoogleHost(host: string): boolean {
  return /(^|\.)google\.[a-z.]+$/.test(host) || host === 'googleadservices.com';
}

export function classifySource(p: VisitParams, refHost: string | null): TrafficSource {
  const source = (p.utmSource || '').toLowerCase();
  const medium = (p.utmMedium || '').toLowerCase();

  if (p.partner && /^PX[0-9]{3,6}$/i.test(p.partner)) return 'partner';

  if (META_SOURCES.has(source)) {
    if (PAID_MEDIUMS.has(medium) || p.metaAdId || p.metaCampaignId || p.metaAdsetId) return 'meta_ads';
    return 'meta';
  }
  if (p.metaAdId || p.metaAdsetId) return 'meta_ads';
  if (p.fbclid) return 'meta';

  if (p.gclid || (source === 'google' && PAID_MEDIUMS.has(medium))) return 'google_ads';
  if (source === 'google') return 'google';
  if (source === 'whatsapp' || source === 'wa') return 'whatsapp';
  if (source) return 'other';

  if (refHost) {
    if (isMetaHost(refHost)) return 'meta';
    if (isGoogleHost(refHost)) return 'google';
    if (/(^|\.)(whatsapp\.com|wa\.me)$/.test(refHost)) return 'whatsapp';
    return 'other';
  }
  return 'direct';
}

/** Meta counts both tagged ad clicks and untagged Facebook/Instagram clicks. */
export function isMetaSource(source: string | null | undefined): boolean {
  return source === 'meta_ads' || source === 'meta';
}

/** "mobile" | "tablet" | "desktop" from a user agent (rough, for charts only). */
export function deviceFromUserAgent(ua: string | null | undefined): string {
  const s = (ua || '').toLowerCase();
  if (/ipad|tablet|(android(?!.*mobile))/.test(s)) return 'tablet';
  if (/mobi|iphone|android/.test(s)) return 'mobile';
  return 'desktop';
}

/**
 * Indian WhatsApp number in international digits ("919876543210"), or null.
 * Accepts "98765 43210", "+91 98765-43210", "09876543210", "919876543210",
 * and other countries when written with a leading "+".
 */
export function normalizeWhatsApp(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 24) return null;
  if (/[^\d+\-\s().]/.test(trimmed)) return null;
  const plus = trimmed.startsWith('+');
  let digits = trimmed.replace(/\D/g, '');
  if (!plus && digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) return /^[6-9]/.test(digits) ? `91${digits}` : null;
  if (digits.length === 12 && digits.startsWith('91')) return /^91[6-9]/.test(digits) ? digits : null;
  if (plus && digits.length >= 8 && digits.length <= 15 && !digits.startsWith('0')) return digits;
  return null;
}

/** "+91 98765 43210" style display for an international digit string. */
export function formatWhatsApp(digits: string | null | undefined): string {
  if (!digits) return '';
  if (digits.length === 12 && digits.startsWith('91')) return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  return `+${digits}`;
}

/** Click-to-chat link (free; opens WhatsApp with the message ready to send). */
export function whatsappLink(digits: string, text: string): string {
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
