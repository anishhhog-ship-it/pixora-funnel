/**
 * Reads a business from a Google Maps share link without any paid Google API.
 *
 * A share link (maps.app.goo.gl/…) redirects to a Google Maps URL such as
 * /maps/place/<Name>/@lat,lng,…/data=…!1s0x3be7d1…:0x794ca4…!… . The
 * `0x…:0x…` pair is the place's feature id, and a Google place ID ("ChIJ…")
 * is that same pair encoded as a small protobuf, so it can be computed here.
 */

const URL_IN_TEXT = /https?:\/\/[^\s<>"']+|(?:maps\.app\.goo\.gl|goo\.gl|g\.page|g\.co)\/[^\s<>"']+/i;

/** The first link in pasted text (Google Maps often copies "Name\nAddress\nlink"). */
export function extractFirstUrl(text: string): string {
  const match = URL_IN_TEXT.exec(text || '');
  if (!match) return '';
  const raw = match[0].replace(/[),.;!]+$/, '');
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

/** Hosts the server may contact while following a pasted link. */
export function isGoogleMapsHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'maps.app.goo.gl' || host === 'goo.gl' || host === 'g.co' ||
    host === 'g.page' || host.endsWith('.g.page') ||
    /^(www\.|maps\.|search\.|local\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host)
  );
}

/** "0xAAA:0xBBB" → "ChIJ…" place ID. */
export function placeIdFromFeatureId(featureId: string): string | null {
  const m = /^0x([0-9a-f]{1,16}):0x([0-9a-f]{1,16})$/i.exec(featureId.trim());
  if (!m || /^0+$/.test(m[1])) return null;
  const bytes = new Uint8Array(20);
  bytes.set([0x0a, 0x12, 0x09], 0);
  writeUint64LE(bytes, 3, BigInt(`0x${m[1]}`));
  bytes[11] = 0x11;
  writeUint64LE(bytes, 12, BigInt(`0x${m[2]}`));
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function writeUint64LE(target: Uint8Array, offset: number, value: bigint) {
  for (let i = 0; i < 8; i++) target[offset + i] = Number((value >> BigInt(8 * i)) & BigInt(0xff));
}

export interface MapsLinkInfo {
  name: string;
  placeId: string;
  featureId: string;
  cid: string;
  lat: number | null;
  lng: number | null;
  /** g.page/r/…/review links already open Google's review form. */
  reviewLink: string;
}

const num = (v: string | undefined) => {
  const n = v === undefined ? NaN : Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Everything useful in one Google Maps URL. */
export function parseGoogleMapsUrl(raw: string): MapsLinkInfo {
  const info: MapsLinkInfo = { name: '', placeId: '', featureId: '', cid: '', lat: null, lng: null, reviewLink: '' };
  let url: URL;
  try { url = new URL(raw); } catch { return info; }
  if (!isGoogleMapsHost(url.hostname)) return info;

  let text = url.pathname + url.search;
  try { text = decodeURIComponent(text); } catch { /* keep raw */ }

  const place = /\/maps\/place\/([^/@]+)/.exec(url.pathname);
  if (place) {
    try { info.name = decodeURIComponent(place[1].replace(/\+/g, ' ')).trim(); } catch { info.name = place[1].replace(/\+/g, ' ').trim(); }
  }
  if (!info.name) info.name = (url.searchParams.get('q') || '').replace(/^place_id:.*/, '').trim();

  const feature = /!1s(0x[0-9a-f]{1,16}:0x[0-9a-f]{1,16})/i.exec(text) || /[?&]ftid=(0x[0-9a-f]{1,16}:0x[0-9a-f]{1,16})/i.exec(text);
  if (feature) {
    info.featureId = feature[1].toLowerCase();
    info.placeId = placeIdFromFeatureId(info.featureId) || '';
  }
  const directPlace = url.searchParams.get('placeid') || url.searchParams.get('query_place_id') || /place_id:([A-Za-z0-9_-]{16,})/.exec(text)?.[1] || '';
  if (!info.placeId && /^ChI[A-Za-z0-9_-]{16,}$/.test(directPlace)) info.placeId = directPlace;

  const cid = url.searchParams.get('cid');
  if (cid && /^\d{5,25}$/.test(cid)) info.cid = cid;

  const pin = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(text) || /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(text);
  if (pin) {
    info.lat = num(pin[1]);
    info.lng = num(pin[2]);
  }

  if (url.hostname.toLowerCase().endsWith('g.page') && /\/review\/?$/.test(url.pathname)) info.reviewLink = url.toString();
  return info;
}

/** Cleans an OpenStreetMap city name such as "Jaipur Municipal Corporation". */
export function cleanCityName(raw: string): string {
  return (raw || '')
    .replace(/\s+(Municipal Corporation|Municipal Council|Municipality|Nagar Nigam|Nagar Palika( Parishad)?|Cantonment( Board)?|District|Tehsil|Taluka|Mandal)$/i, '')
    .replace(/^(.{3,})\s+City$/i, '$1')
    .trim();
}
