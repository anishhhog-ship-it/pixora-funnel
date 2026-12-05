/**
 * Checks what a new owner sends from the sign-up flow before anything is
 * saved. Pure functions, shared by the browser and the server route.
 */

export const ONBOARDING_LIMITS = { name: 80, category: 80, city: 60, address: 200, phone: 20, url: 500 } as const;

export interface OnboardingBusinessInput {
  name: string;
  /** What the owner calls their business type, e.g. "Home decor store". */
  category: string;
  city: string;
  address: string;
  phone: string;
  website: string;
  placeId: string;
  mapsUrl: string;
  reviewUrl: string;
}

type Parsed = { ok: true; value: OnboardingBusinessInput } | { ok: false; error: string };

const PLACE_ID = /^[A-Za-z0-9_-]{16,300}$/;

function clean(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function toUrl(raw: string): URL | null {
  const value = raw.trim();
  if (!value) return null;
  try {
    return new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }
}

/** A Google Maps, Google Business or Google review link (https only). */
export function isGoogleLink(raw: string): boolean {
  const url = toUrl(raw);
  if (!url || url.protocol !== 'https:') return false;
  const host = url.hostname.toLowerCase();
  return (
    host === 'g.page' || host.endsWith('.g.page') ||
    host === 'goo.gl' || host === 'maps.app.goo.gl' || host === 'g.co' ||
    /(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host)
  );
}

export function normalizeGoogleLink(raw: string): string {
  const url = toUrl(raw);
  return url && isGoogleLink(url.toString()) ? url.toString() : '';
}

export function isPlaceId(raw: string): boolean {
  return PLACE_ID.test(raw);
}

export function reviewUrlForPlace(placeId: string): string {
  return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`;
}

/** Best guess at the city in a Google address such as "12, MG Road, Bengaluru, Karnataka 560038, India". */
export function guessCity(address: string): string {
  const parts = (address || '').split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length && /^india$/i.test(parts[parts.length - 1])) parts.pop();
  const pin = parts.findIndex((p) => /\b\d{6}\b/.test(p));
  if (pin > 0) return parts[pin - 1];
  if (pin === 0) return '';
  return parts.length >= 2 ? parts[parts.length - 2] : parts[0] || '';
}

/** Lowercase page address made from the business name. */
export function slugBase(name: string): string {
  return (name || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '') || 'business';
}

export function parseOnboardingBusiness(body: unknown): Parsed {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Something went wrong. Please try again.' };
  const b = body as Record<string, unknown>;

  const name = clean(b.name, ONBOARDING_LIMITS.name);
  if (name.length < 2) return { ok: false, error: 'Enter your business name.' };

  const city = clean(b.city, ONBOARDING_LIMITS.city);
  if (city.length < 2) return { ok: false, error: 'Enter your city.' };

  const category = clean(b.category ?? b.categoryId, 60);
  if (category.length < 2) return { ok: false, error: 'Tell us what kind of business this is.' };
  const address = clean(b.address, ONBOARDING_LIMITS.address);
  const phone = clean(b.phone, ONBOARDING_LIMITS.phone).replace(/[^\d+\-\s()]/g, '').trim();

  const websiteUrl = toUrl(clean(b.website, ONBOARDING_LIMITS.url));
  const website = websiteUrl && /^https?:$/.test(websiteUrl.protocol) ? websiteUrl.toString() : '';

  const rawPlace = clean(b.placeId, 300);
  const placeId = isPlaceId(rawPlace) ? rawPlace : '';
  const mapsUrl = normalizeGoogleLink(clean(b.mapsUrl, ONBOARDING_LIMITS.url));
  const pastedLink = clean(b.reviewLink, ONBOARDING_LIMITS.url);
  const reviewLink = normalizeGoogleLink(pastedLink);

  if (!placeId && pastedLink && !reviewLink) {
    return { ok: false, error: 'That isn’t a Google link. Copy the link from Google Maps and paste it here.' };
  }
  if (!placeId && !reviewLink) {
    return { ok: false, error: 'Choose your business on Google, or paste your Google Maps link.' };
  }

  return {
    ok: true,
    value: {
      name,
      category,
      city,
      address,
      phone,
      website,
      placeId,
      mapsUrl: mapsUrl || (placeId ? '' : reviewLink),
      reviewUrl: placeId ? reviewUrlForPlace(placeId) : reviewLink,
    },
  };
}
