/* eslint-disable @typescript-eslint/no-explicit-any -- service-role Supabase client; the generated types do not cover the owner-app tables */
import { getSupabaseAdminClient } from '@/lib/supabase/server';

/**
 * Links a new account to the website visit that brought it (server only).
 *
 * The visitor cookie is first-party and only used for the owner's own
 * marketing numbers (it never decides money for anyone, unlike the signed
 * partner cookies). Locked once per account: the last visit with a real
 * source (an ad, Google, WhatsApp...) in the 30 days before sign-up wins;
 * with none, the account counts as "direct".
 */

export const MARKETING_VISITOR_COOKIE = 'px_mv';
const WINDOW_DAYS = 30;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Db = any;

export function readMarketingVisitorId(req: Request): string | null {
  const header = req.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === MARKETING_VISITOR_COOKIE) {
      const value = decodeURIComponent(rest.join('='));
      return UUID_RE.test(value) ? value : null;
    }
  }
  return null;
}

interface VisitRow {
  occurred_at: string;
  source: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  meta_campaign_id: string | null;
  meta_adset_id: string | null;
  meta_ad_id: string | null;
  fbclid: string | null;
}

/** Visits are newest first. Last visit with a real source wins, else the oldest visit. */
export function pickAttributionVisit<T extends { source: string }>(visits: T[]): T | null {
  if (!visits.length) return null;
  return visits.find((v) => v.source !== 'direct') || visits[visits.length - 1];
}

/** Idempotent. Never throws (tracking must not break sign-up). Returns the locked source. */
export async function linkMarketingSource(
  req: Request,
  user: { id: string; created_at?: string | null },
  db: Db = getSupabaseAdminClient(),
): Promise<string | null> {
  try {
    const { data: existing } = await db.from('marketing_attributions').select('source').eq('auth_user_id', user.id).maybeSingle();
    if (existing) return existing.source;

    const signedUpAt = user.created_at ? new Date(user.created_at) : new Date();
    // Only lock for accounts made recently; an old account logging in on a new phone isn't a new sign-up.
    if (Date.now() - signedUpAt.getTime() > 3 * 86_400_000) {
      await db.from('marketing_attributions').insert({ auth_user_id: user.id, source: 'direct', signed_up_at: signedUpAt.toISOString() });
      return 'direct';
    }

    const visitorId = readMarketingVisitorId(req);
    let visit: VisitRow | null = null;
    let firstVisitAt: string | null = null;
    if (visitorId) {
      const from = new Date(signedUpAt.getTime() - WINDOW_DAYS * 86_400_000).toISOString();
      const until = new Date(signedUpAt.getTime() + 15 * 60_000).toISOString();
      const { data: visits } = await db
        .from('site_visits')
        .select('occurred_at, source, utm_source, utm_medium, utm_campaign, utm_content, meta_campaign_id, meta_adset_id, meta_ad_id, fbclid')
        .eq('visitor_id', visitorId)
        .gte('occurred_at', from)
        .lte('occurred_at', until)
        .order('occurred_at', { ascending: false })
        .limit(100);
      visit = pickAttributionVisit((visits || []) as VisitRow[]);
      firstVisitAt = visits?.length ? visits[visits.length - 1].occurred_at : null;
    }

    const { error } = await db.from('marketing_attributions').insert({
      auth_user_id: user.id,
      visitor_id: visitorId,
      source: visit?.source || 'direct',
      utm_source: visit?.utm_source ?? null,
      utm_medium: visit?.utm_medium ?? null,
      utm_campaign: visit?.utm_campaign ?? null,
      utm_content: visit?.utm_content ?? null,
      meta_campaign_id: visit?.meta_campaign_id ?? null,
      meta_adset_id: visit?.meta_adset_id ?? null,
      meta_ad_id: visit?.meta_ad_id ?? null,
      fbclid: visit?.fbclid ?? null,
      first_visit_at: firstVisitAt,
      signed_up_at: signedUpAt.toISOString(),
    });
    if (error && error.code !== '23505') console.warn('marketing attribution not saved:', error.message);
    return visit?.source || 'direct';
  } catch (err) {
    console.warn('marketing attribution failed:', (err as Error)?.message);
    return null;
  }
}