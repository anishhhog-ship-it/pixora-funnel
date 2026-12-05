/**
 * Read-only data for public marketing surfaces (home page, paused funnel
 * screen). Server-only: it uses the service-role client and returns only
 * aggregate, non-tenant values.
 */
import { getSupabaseAdminClient } from '@/lib/supabase/server';

export interface PublicPlan {
  slug: 'lifetime_software' | 'lifetime_software_nfc';
  name: string;
  priceInr: number;
}

export interface PublicStats {
  funnelsCreated: number | null;
  reviewsSent: number | null;
  rankedFirst: { count: number; search: string; checkedOn: string } | null;
}

const FALLBACK_PLANS: Record<PublicPlan['slug'], PublicPlan> = {
  lifetime_software: { slug: 'lifetime_software', name: 'Lifetime software', priceInr: 2599 },
  lifetime_software_nfc: { slug: 'lifetime_software_nfc', name: 'Lifetime + NFC card', priceInr: 2999 },
};

/** Active lifetime plan prices as configured by the admin in commercial_plans. */
export async function getPublicPlans(): Promise<Record<PublicPlan['slug'], PublicPlan>> {
  try {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from('commercial_plans')
      .select('slug, price_inr, is_active')
      .in('slug', ['lifetime_software', 'lifetime_software_nfc'])
      .eq('is_active', true);
    if (error || !data) return FALLBACK_PLANS;
    const plans = { ...FALLBACK_PLANS };
    for (const row of data as Array<{ slug: string; price_inr: number | null }>) {
      if ((row.slug === 'lifetime_software' || row.slug === 'lifetime_software_nfc') && Number(row.price_inr) > 0) {
        plans[row.slug] = { ...plans[row.slug], priceInr: Number(row.price_inr) };
      }
    }
    return plans;
  } catch {
    return FALLBACK_PLANS;
  }
}

function positiveInt(value: unknown): number | null {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Admin-maintained headline numbers from platform_stats (row 1). The public
 * counter RPC was closed in the 2026-11-30 security migration, so these only
 * change when an admin edits them. "Ranked #1" is shown only when the count,
 * the search it was checked for and the check date are all recorded.
 */
export async function getPublicStats(): Promise<PublicStats> {
  const empty: PublicStats = { funnelsCreated: null, reviewsSent: null, rankedFirst: null };
  try {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase.from('platform_stats').select('*').eq('id', 1).maybeSingle();
    if (error || !data) return empty;
    const row = data as Record<string, unknown>;
    const rankedCount = positiveInt(row.ranked_first_count);
    const rankedSearch = typeof row.ranked_first_search === 'string' ? row.ranked_first_search.trim() : '';
    const rankedCheckedOn = typeof row.ranked_first_checked_on === 'string' ? row.ranked_first_checked_on : '';
    return {
      funnelsCreated: positiveInt(row.live_funnels),
      reviewsSent: positiveInt(row.reviews_delivered),
      rankedFirst: rankedCount && rankedSearch && rankedCheckedOn
        ? { count: rankedCount, search: rankedSearch, checkedOn: rankedCheckedOn }
        : null,
    };
  } catch {
    return empty;
  }
}

export function formatIndianNumber(n: number): string {
  return n.toLocaleString('en-IN');
}
