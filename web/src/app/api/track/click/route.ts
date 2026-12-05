import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import {
  REFERRAL_COOKIE,
  VISITOR_COOKIE,
  VISITOR_COOKIE_MAX_AGE_S,
  newVisitorId,
  parseTrackingParams,
  privacyHash,
  safeLandingPath,
  signCookieValue,
} from '@/services/partnerProgram/attributionCookie';
import { attributionSecret, loadProgramSettings, readAttributionCookies, recordAcquisitionEvent } from '@/services/partnerProgram/attribution';

export const dynamic = 'force-dynamic';

/**
 * GET /api/track/click?partner=PX001&utm_...&to=/path
 * Records a partner click and sets signed HttpOnly cookies, then redirects to
 * the clean landing page. Unknown/inactive partners are ignored silently
 * (the visitor still lands normally). Never trusts anything for commission
 * by itself: attribution is decided later on the server at registration.
 */
export async function GET(req: NextRequest) {
  const landing = safeLandingPath(req.nextUrl.searchParams.get('to'));
  const response = NextResponse.redirect(new URL(landing, req.nextUrl.origin), 302);
  response.headers.set('Cache-Control', 'no-store');

  const secret = attributionSecret();
  const params = parseTrackingParams(req.nextUrl.searchParams);
  if (!secret || !params) {
    if (!secret) console.warn('ATTRIBUTION_COOKIE_SECRET missing or too short; partner click not tracked');
    return response;
  }

  try {
    const db = getSupabaseAdminClient() as any;
    const { data: partner } = await db.from('partners').select('id, status').eq('code', params.partnerCode).maybeSingle();
    if (!partner || partner.status !== 'active') return response;

    let linkId: string | null = null;
    let campaignId: string | null = null;
    if (params.linkId) {
      const { data: link } = await db.from('partner_links').select('id, campaign_id, status').eq('id', params.linkId).eq('partner_id', partner.id).maybeSingle();
      if (link?.status === 'active') {
        linkId = link.id;
        campaignId = link.campaign_id;
      }
    }
    if (!campaignId && params.utmCampaign) {
      const { data: campaign } = await db.from('partner_campaigns').select('id, status').eq('partner_id', partner.id).eq('utm_campaign', params.utmCampaign).maybeSingle();
      if (campaign && ['approved', 'active'].includes(campaign.status)) campaignId = campaign.id;
    }

    const existing = readAttributionCookies(req);
    const visitorId = existing.visitorId || newVisitorId();
    const forwardedFor = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null;

    const { data: touch, error } = await db.from('referral_touches').insert({
      partner_id: partner.id,
      link_id: linkId,
      campaign_id: campaignId,
      visitor_id: visitorId,
      utm_source: params.utmSource,
      utm_medium: params.utmMedium,
      utm_campaign: params.utmCampaign,
      utm_content: params.utmContent,
      utm_term: params.utmTerm,
      meta_campaign_id: params.metaCampaignId,
      meta_adset_id: params.metaAdsetId,
      meta_ad_id: params.metaAdId,
      fbclid: params.fbclid,
      landing_path: landing,
      ip_hash: privacyHash(secret, forwardedFor),
      ua_hash: privacyHash(secret, req.headers.get('user-agent')),
    }).select('id').single();
    if (error || !touch) {
      console.warn('referral touch not recorded:', error?.message);
      return response;
    }

    const { config } = await loadProgramSettings(db).catch(() => ({ config: { attributionWindowDays: 30 } as { attributionWindowDays: number } }));
    const secure = req.nextUrl.protocol === 'https:';
    response.cookies.set(VISITOR_COOKIE, signCookieValue(secret, VISITOR_COOKIE, visitorId), {
      httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: VISITOR_COOKIE_MAX_AGE_S,
    });
    response.cookies.set(REFERRAL_COOKIE, signCookieValue(secret, REFERRAL_COOKIE, touch.id), {
      httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: config.attributionWindowDays * 86_400,
    });

    await recordAcquisitionEvent({
      eventId: `partner_landing_visit:${touch.id}`,
      type: 'partner_landing_visit',
      visitorId,
      partnerId: partner.id,
      touchId: touch.id,
      campaignId,
      properties: { landingPath: landing, utmCampaign: params.utmCampaign, utmSource: params.utmSource },
    }, db);
  } catch (err) {
    console.warn('partner click tracking failed:', (err as Error)?.message);
  }

  return response;
}
