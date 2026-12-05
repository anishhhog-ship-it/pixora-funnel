import { supabase } from '@/lib/supabase/client';

/** A business read from a Google Maps share link (see /api/places/from-link). */
export interface MapsListing {
  name: string;
  placeId: string;
  reviewUrl: string;
  mapsUrl: string;
  city: string;
}

export type MapsLinkResult =
  | { ok: true; listing: MapsListing }
  | { ok: false; error: string; signedOut?: boolean };

/** Reads the business behind a pasted Google Maps link. Free; needs a signed-in user. */
export async function lookUpMapsLink(link: string): Promise<MapsLinkResult> {
  const text = link.trim();
  if (!text) return { ok: false, error: 'Paste the link you copied from Google Maps.' };

  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { ok: false, signedOut: true, error: 'Your session ended. Please log in again.' };

  try {
    const res = await fetch('/api/places/from-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ link: text }),
    });
    if (res.status === 401) return { ok: false, signedOut: true, error: 'Your session ended. Please log in again.' };
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.place) {
      return { ok: false, error: json?.error || 'We couldn’t read that link. Please copy it again from Google Maps.' };
    }
    return { ok: true, listing: json.place as MapsListing };
  } catch {
    return { ok: false, error: 'Could not reach the server. Check your connection and try again.' };
  }
}
