/**
 * Remembers that a customer left the review page for Google, so that coming
 * back (switching tabs, or an in-app browser reloading the page) shows the
 * thank-you screen instead of the "paste and post" instructions.
 */

const KEY = (slug: string) => `pixora_left_for_google:${slug}`;
/** After this long a fresh scan starts a new review again. */
export const RETURN_WINDOW_MS = 2 * 60 * 60 * 1000;

export function markLeftForGoogle(slug: string, now = Date.now()) {
  try { localStorage.setItem(KEY(slug), String(now)); } catch { /* storage blocked */ }
}

export function leftForGoogleRecently(slug: string, now = Date.now()): boolean {
  try {
    const at = Number(localStorage.getItem(KEY(slug)) || 0);
    return at > 0 && now - at >= 0 && now - at < RETURN_WINDOW_MS;
  } catch {
    return false;
  }
}

export function clearLeftForGoogle(slug: string) {
  try { localStorage.removeItem(KEY(slug)); } catch { /* storage blocked */ }
}
