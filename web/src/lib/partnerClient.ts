import { supabase } from '@/lib/supabase/client';

/** Browser helpers for the /partners app. All authorization happens server-side. */

export class PartnerAuthError extends Error {}

export async function partnerFetch<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new PartnerAuthError('Sign in to continue.');
  const res = await fetch(path, {
    ...init,
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
      Authorization: `Bearer ${session.access_token}`,
    },
    cache: 'no-store',
  });
  const json = await res.json().catch(() => ({}));
  if (res.status === 401) throw new PartnerAuthError(json.error || 'Sign in to continue.');
  if (!res.ok || json.success === false) throw new Error(json.error || 'Something went wrong. Please try again.');
  return json as T;
}

/** ₹ from paise; shows paise only when there are any. */
export function inr(paise: number | null | undefined): string {
  const value = Number(paise || 0) / 100;
  const hasFraction = Number(paise || 0) % 100 !== 0;
  return `₹${value.toLocaleString('en-IN', { minimumFractionDigits: hasFraction ? 2 : 0, maximumFractionDigits: 2 })}`;
}

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
}

export function pct(bps: number): string {
  return `${(bps / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;
}
