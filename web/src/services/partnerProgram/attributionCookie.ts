import { createHash, createHmac, randomUUID, timingSafeEqual } from 'crypto';

/**
 * Signed first-party attribution cookies (pure helpers, no app imports).
 *
 *   px_vid : visitor id (random UUID), signed, HttpOnly, ~1 year
 *   px_ref : last partner touch id, signed, HttpOnly, attribution-window long
 *
 * Values are `<value>.<base64url HMAC-SHA256(secret, name + ":" + value)>`.
 * The cookie name is part of the MAC so a px_vid value can't be replayed as px_ref.
 */

export const VISITOR_COOKIE = 'px_vid';
export const REFERRAL_COOKIE = 'px_ref';
export const VISITOR_COOKIE_MAX_AGE_S = 365 * 24 * 60 * 60;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mac(secret: string, name: string, value: string): string {
  return createHmac('sha256', secret).update(`${name}:${value}`).digest('base64url');
}

export function signCookieValue(secret: string, name: string, value: string): string {
  return `${value}.${mac(secret, name, value)}`;
}

/** Returns the value if the signature is valid and it is a UUID, else null. */
export function verifyCookieValue(secret: string, name: string, signed: string | undefined | null): string | null {
  if (!signed || signed.length > 200) return null;
  const dot = signed.lastIndexOf('.');
  if (dot <= 0) return null;
  const value = signed.slice(0, dot);
  if (!UUID_RE.test(value)) return null;
  const expected = Buffer.from(mac(secret, name, value));
  const provided = Buffer.from(signed.slice(dot + 1));
  return expected.length === provided.length && timingSafeEqual(expected, provided) ? value : null;
}

export function newVisitorId(): string {
  return randomUUID();
}

/** Non-reversible, secret-salted hash for IP / user agent (fraud review only). */
export function privacyHash(secret: string, value: string | null | undefined): string | null {
  if (!value) return null;
  return createHash('sha256').update(`${secret}|${value}`).digest('hex').slice(0, 32);
}

export const PARTNER_CODE_RE = /^PX[0-9]{3,6}$/;

const MAX_PARAM = 120;
const clean = (v: string | null) => {
  if (!v) return null;
  const t = v.trim();
  return t ? t.slice(0, MAX_PARAM) : null;
};

export interface TrackingParams {
  partnerCode: string;
  linkId: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  utmTerm: string | null;
  metaCampaignId: string | null;
  metaAdsetId: string | null;
  metaAdId: string | null;
  fbclid: string | null;
}

/** Read tracking parameters from a URL; null when there is no valid partner code. */
export function parseTrackingParams(params: URLSearchParams): TrackingParams | null {
  const partnerCode = (params.get('partner') || '').trim().toUpperCase();
  if (!PARTNER_CODE_RE.test(partnerCode)) return null;
  const link = clean(params.get('pxl'));
  return {
    partnerCode,
    linkId: link && UUID_RE.test(link) ? link : null,
    utmSource: clean(params.get('utm_source')),
    utmMedium: clean(params.get('utm_medium')),
    utmCampaign: clean(params.get('utm_campaign')),
    utmContent: clean(params.get('utm_content')),
    utmTerm: clean(params.get('utm_term')),
    metaCampaignId: clean(params.get('campaign_id')),
    metaAdsetId: clean(params.get('adset_id')),
    metaAdId: clean(params.get('ad_id')),
    fbclid: clean(params.get('fbclid')),
  };
}

/** Same-site path only (prevents open redirects through the click route). */
export function safeLandingPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return '/';
  return raw.slice(0, 300);
}
