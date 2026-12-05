import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { requirePartnerSession } from '@/services/partnerProgram/partnerAuth';
import { boundedText, isUuid } from '@/services/salesValidation';
import { safeLandingPath } from '@/services/partnerProgram/attributionCookie';
import { loadProgramSettings } from '@/services/partnerProgram/attribution';

export const dynamic = 'force-dynamic';

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://funnel.pixoraautomations.com').replace(/\/$/, '');
const UTM_RE = /^[A-Za-z0-9_\-.]{1,80}$/;

function buildUrl(code: string, link: any, campaignUtm: string | null): string {
  const url = new URL(`${APP_URL}${link.landing_path || '/'}`);
  url.searchParams.set('partner', code);
  url.searchParams.set('pxl', link.id);
  if (link.utm_source) url.searchParams.set('utm_source', link.utm_source);
  if (link.utm_medium) url.searchParams.set('utm_medium', link.utm_medium);
  if (campaignUtm) url.searchParams.set('utm_campaign', campaignUtm);
  if (link.utm_content) url.searchParams.set('utm_content', link.utm_content);
  if (link.utm_term) url.searchParams.set('utm_term', link.utm_term);
  return url.toString();
}

/** GET — this agency's tracking links (own data only). */
export async function GET(req: NextRequest) {
  const access = await requirePartnerSession(req);
  if (!access.ok) return access.response;
  const { session } = access;

  const db = getSupabaseAdminClient() as any;
  const { data, error } = await db
    .from('partner_links')
    .select('id, label, landing_path, utm_source, utm_medium, utm_content, utm_term, status, created_at, partner_campaigns(id, name, utm_campaign, status)')
    .eq('partner_id', session.partnerId)
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ success: false, error: 'Could not load links' }, { status: 500 });

  const { config } = await loadProgramSettings(db).catch(() => ({ config: null as any }));
  return NextResponse.json({
    success: true,
    baseUrl: `${APP_URL}/?partner=${session.partnerCode}`,
    attributionWindowDays: config?.attributionWindowDays ?? 30,
    firstPurchaseWindowDays: config?.firstPurchaseWindowDays ?? 30,
    links: (data || []).map((l: any) => ({
      id: l.id,
      label: l.label,
      status: l.status,
      createdAt: l.created_at,
      campaign: l.partner_campaigns ? { id: l.partner_campaigns.id, name: l.partner_campaigns.name, status: l.partner_campaigns.status } : null,
      url: buildUrl(session.partnerCode, l, l.partner_campaigns?.utm_campaign ?? null),
    })),
  });
}

/** POST — create a tracking link { label, landingPath?, campaignId?, utmSource?, utmMedium?, utmContent?, utmTerm? } */
export async function POST(req: NextRequest) {
  const access = await requirePartnerSession(req);
  if (!access.ok) return access.response;
  const { session } = access;

  const body = await req.json().catch(() => ({}));
  const label = boundedText(body.label, 80);
  if (!label) return NextResponse.json({ success: false, error: 'Give the link a name' }, { status: 400 });

  const utm: Record<string, string | null> = {};
  for (const [key, column] of [['utmSource', 'utm_source'], ['utmMedium', 'utm_medium'], ['utmContent', 'utm_content'], ['utmTerm', 'utm_term']] as const) {
    const v = typeof body[key] === 'string' ? body[key].trim() : '';
    if (v && !UTM_RE.test(v)) return NextResponse.json({ success: false, error: `${key} may only use letters, numbers, - _ .` }, { status: 400 });
    utm[column] = v || null;
  }

  const db = getSupabaseAdminClient() as any;
  let campaignId: string | null = null;
  if (body.campaignId) {
    if (!isUuid(body.campaignId)) return NextResponse.json({ success: false, error: 'Invalid campaign' }, { status: 400 });
    const { data: campaign } = await db.from('partner_campaigns').select('id').eq('id', body.campaignId).eq('partner_id', session.partnerId).maybeSingle();
    if (!campaign) return NextResponse.json({ success: false, error: 'Campaign not found' }, { status: 404 });
    campaignId = campaign.id;
  }

  const landingPath = safeLandingPath(typeof body.landingPath === 'string' ? body.landingPath : '/');
  if (!/^\/[A-Za-z0-9/_-]*$/.test(landingPath)) return NextResponse.json({ success: false, error: 'Invalid landing page' }, { status: 400 });

  const { data, error } = await db.from('partner_links').insert({
    partner_id: session.partnerId,
    campaign_id: campaignId,
    label,
    landing_path: landingPath,
    ...utm,
    created_by: session.userId,
  }).select('id, label, landing_path, utm_source, utm_medium, utm_content, utm_term, status, campaign_id').single();
  if (error) return NextResponse.json({ success: false, error: 'Could not create link' }, { status: 500 });

  let campaignUtm: string | null = null;
  if (campaignId) {
    const { data: c } = await db.from('partner_campaigns').select('utm_campaign').eq('id', campaignId).maybeSingle();
    campaignUtm = c?.utm_campaign ?? null;
  }
  return NextResponse.json({ success: true, link: { id: data.id, label: data.label, url: buildUrl(session.partnerCode, data, campaignUtm) } });
}
