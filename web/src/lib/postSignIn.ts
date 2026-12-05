import { supabase } from '@/lib/supabase/client';
import { authService } from '@/services/authService';
import { claimAttribution } from '@/lib/acquisitionClient';

const ACTIVE_BIZ_KEY = 'pixora_active_business_slug';

/** Same-site path from ?redirect=, or '' (never an external URL). */
export function safeRedirect(raw: string | null | undefined): string {
  const value = (raw || '').trim();
  return value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\') ? value : '';
}

/**
 * Where a signed-in person should land: admins to /admin, sales staff to
 * /sales, partners to /partners, business owners to their dashboard (or the
 * page that asked them to sign in), and new owners to onboarding.
 * Roles are decided by the server.
 */
export async function destinationAfterSignIn(requested = ''): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return '/login';
  const auth = { Authorization: `Bearer ${token}` };

  await authService.syncSessionUser();
  void claimAttribution();

  const staff = await fetch('/api/sales/me', { headers: auth })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (j?.success ? j.staff : null))
    .catch(() => null);
  if (staff?.isPlatformAdmin) return requested.startsWith('/admin') ? requested : '/admin';
  if (staff) return requested.startsWith('/sales') ? requested : '/sales';

  const partner = await fetch('/api/partners/me', { headers: auth }).then((r) => r.ok).catch(() => false);
  if (partner) return requested.startsWith('/partners') ? requested : '/partners';

  const owned = await fetch('/api/onboarding/business', { headers: auth })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  if (owned?.business?.slug) {
    try { localStorage.setItem(ACTIVE_BIZ_KEY, owned.business.slug); } catch { /* storage blocked */ }
    return requested && !requested.startsWith('/admin') && !requested.startsWith('/sales') ? requested : '/dashboard';
  }
  return '/onboarding';
}
