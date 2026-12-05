import { supabase } from '@/lib/supabase/client';

/**
 * Browser helpers for first-party acquisition tracking. These only *report*
 * that something happened; the server decides partner attribution from signed
 * cookies and its own records. Failures are swallowed (tracking must never
 * block the user).
 */

type ClientEvent = 'signup_started' | 'funnel_preview_opened' | 'checkout_started' | 'business_profile_created' | 'funnel_draft_created';

async function authHeader(): Promise<Record<string, string>> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {};
  } catch {
    return {};
  }
}

/** Lock partner attribution for the signed-in user (idempotent, server-decided). */
export async function claimAttribution(): Promise<void> {
  try {
    const headers = await authHeader();
    if (!headers.Authorization) return;
    await fetch('/api/attribution/claim', { method: 'POST', headers, credentials: 'same-origin', keepalive: true });
  } catch {
    // ignore
  }
}

export async function trackAcquisitionEvent(type: ClientEvent, extra: { businessId?: string } = {}): Promise<void> {
  try {
    const headers = { 'Content-Type': 'application/json', ...(await authHeader()) };
    await fetch('/api/track/event', {
      method: 'POST',
      headers,
      credentials: 'same-origin',
      keepalive: true,
      body: JSON.stringify({
        type,
        clientEventId: crypto.randomUUID(),
        businessId: extra.businessId,
        path: typeof window !== 'undefined' ? window.location.pathname : undefined,
      }),
    });
  } catch {
    // ignore
  }
}
