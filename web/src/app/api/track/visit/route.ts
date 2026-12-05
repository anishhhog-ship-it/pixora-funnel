/* eslint-disable @typescript-eslint/no-explicit-any -- service-role Supabase client; the generated types do not cover the owner-app tables */
import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import {
  classifySource,
  deviceFromUserAgent,
  hasCampaignParams,
  readVisitParams,
  referrerHost,
} from '@/services/marketingSource';
import { MARKETING_VISITOR_COOKIE, readMarketingVisitorId } from '@/services/marketingAttribution';

export const dynamic = 'force-dynamic';

const SESSION_GAP_MS = 30 * 60 * 1000;
const BOT_RE = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|headless|lighthouse|pingdom/i;

/**
 * POST /api/track/visit  { path, referrer, params: { utm_source, ..., fbclid } }
 * Records one row per visit (a new visit after 30 quiet minutes, or whenever
 * the URL carries new ad parameters). Sets a first-party visitor cookie.
 * Never blocks the page: failures are swallowed.
 */
export async function POST(req: NextRequest) {
  const ok = NextResponse.json({ success: true });
  try {
    const ua = req.headers.get('user-agent') || '';
    if (!ua || BOT_RE.test(ua)) return ok;

    const body = await req.json().catch(() => ({}));
    const path = typeof body.path === 'string' && body.path.startsWith('/') ? body.path.slice(0, 200) : '/';
    const params = readVisitParams(body.params && typeof body.params === 'object' ? body.params : null);
    const refHost = referrerHost(typeof body.referrer === 'string' ? body.referrer : null, req.nextUrl.hostname);
    const source = classifySource(params, refHost);

    let visitorId = readMarketingVisitorId(req);
    const isNewVisitor = !visitorId;
    if (!visitorId) visitorId = randomUUID();

    const db = getSupabaseAdminClient() as any;
    if (!isNewVisitor && !hasCampaignParams(params)) {
      const { data: last } = await db
        .from('site_visits')
        .select('occurred_at')
        .eq('visitor_id', visitorId)
        .order('occurred_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (last && Date.now() - Date.parse(last.occurred_at) < SESSION_GAP_MS) return withCookie(ok, req, visitorId);
    }

    const { error } = await db.from('site_visits').insert({
      visitor_id: visitorId,
      path,
      referrer_host: refHost,
      source,
      utm_source: params.utmSource,
      utm_medium: params.utmMedium,
      utm_campaign: params.utmCampaign,
      utm_content: params.utmContent,
      utm_term: params.utmTerm,
      meta_campaign_id: params.metaCampaignId,
      meta_adset_id: params.metaAdsetId,
      meta_ad_id: params.metaAdId,
      fbclid: params.fbclid,
      device: deviceFromUserAgent(ua),
    });
    if (error) console.warn('site visit not recorded:', error.message);
    return withCookie(ok, req, visitorId);
  } catch (err) {
    console.warn('site visit tracking failed:', (err as Error)?.message);
    return ok;
  }
}

function withCookie(res: NextResponse, req: NextRequest, visitorId: string) {
  res.cookies.set(MARKETING_VISITOR_COOKIE, visitorId, {
    httpOnly: true,
    secure: req.nextUrl.protocol === 'https:',
    sameSite: 'lax',
    path: '/',
    maxAge: 365 * 24 * 60 * 60,
  });
  return res;
}