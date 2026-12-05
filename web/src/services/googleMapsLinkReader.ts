/**
 * Server side: turns a pasted Google Maps share link into a business, for
 * free. Only Google hosts are contacted while following redirects; the city
 * comes from the free OpenStreetMap (Photon) service when the link has a pin.
 */
import { cleanCityName, extractFirstUrl, isGoogleMapsHost, parseGoogleMapsUrl, type MapsLinkInfo } from './googleMapsLink';
import { reviewUrlForPlace } from './onboardingInput';

const MAX_HOPS = 5;
const BROWSER_UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36';

export interface LinkedListing {
  name: string;
  placeId: string;
  reviewUrl: string;
  mapsUrl: string;
  city: string;
}

export type ReadResult = { ok: true; listing: LinkedListing } | { ok: false; error: string; status: number };

/** Follows a share link's redirects, only ever contacting Google hosts. */
async function expand(start: string): Promise<string> {
  let current = start;
  for (let hop = 0; hop < MAX_HOPS; hop++) {
    const url = new URL(current);
    if (url.protocol !== 'https:' || !isGoogleMapsHost(url.hostname)) break;
    if (parseGoogleMapsUrl(current).placeId) return current;

    const res = await fetch(current, {
      method: 'GET',
      redirect: 'manual',
      headers: { 'User-Agent': BROWSER_UA, 'Accept-Language': 'en-IN,en;q=0.9' },
      signal: AbortSignal.timeout(6000),
    });
    const location = res.headers.get('location');
    await res.body?.cancel().catch(() => undefined);
    if (res.status < 300 || res.status >= 400 || !location) break;
    const next = new URL(location, current);
    if (!isGoogleMapsHost(next.hostname)) break;
    current = next.toString();
  }
  return current;
}

/** City at a map pin. Best effort: an empty string when unavailable. */
async function cityAt(lat: number, lng: number): Promise<string> {
  try {
    const res = await fetch(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&lang=en&limit=1`, {
      headers: { 'User-Agent': 'PixoraFunnel/1.0' },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return '';
    const json = await res.json();
    const p = json?.features?.[0]?.properties || {};
    return cleanCityName(p.city || p.county || p.district || p.state || '').slice(0, 60);
  } catch {
    return '';
  }
}

export async function readGoogleMapsLink(pasted: string): Promise<ReadResult> {
  const link = extractFirstUrl((pasted || '').slice(0, 2000));
  if (!link) return { ok: false, status: 422, error: 'Paste the link you copied from Google Maps.' };

  let start: URL;
  try { start = new URL(link); } catch { return { ok: false, status: 422, error: 'That link doesn’t look right. Copy it again from Google Maps.' }; }
  if (!isGoogleMapsHost(start.hostname)) {
    return { ok: false, status: 422, error: 'That isn’t a Google Maps link. In Google Maps, open your business, tap Share, then Copy link.' };
  }
  start.protocol = 'https:';

  let finalUrl: string;
  try {
    finalUrl = await expand(start.toString());
  } catch {
    return { ok: false, status: 502, error: 'Google Maps didn’t answer. Please try again in a moment.' };
  }

  // Keep what the pasted link itself said (e.g. a g.page review link) if the redirect adds nothing.
  const first = parseGoogleMapsUrl(start.toString());
  const last = parseGoogleMapsUrl(finalUrl);
  const info: MapsLinkInfo = {
    ...last,
    name: last.name || first.name,
    placeId: last.placeId || first.placeId,
    cid: last.cid || first.cid,
    reviewLink: first.reviewLink || last.reviewLink,
  };
  const reviewUrl = info.placeId ? reviewUrlForPlace(info.placeId) : info.reviewLink || (info.cid ? `https://www.google.com/maps?cid=${info.cid}` : '');
  if (!reviewUrl) {
    return { ok: false, status: 422, error: 'We couldn’t find a business in that link. Open your business itself in Google Maps (not a search or an area), tap Share, then Copy link.' };
  }

  const city = info.lat !== null && info.lng !== null ? await cityAt(info.lat, info.lng) : '';
  return {
    ok: true,
    listing: {
      name: info.name.slice(0, 80),
      placeId: info.placeId,
      reviewUrl,
      mapsUrl: info.placeId ? `https://www.google.com/maps/place/?q=place_id:${info.placeId}` : finalUrl,
      city,
    },
  };
}
