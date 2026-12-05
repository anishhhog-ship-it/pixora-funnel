import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { requirePartnerSession } from '@/services/partnerProgram/partnerAuth';
import { boundedText } from '@/services/salesValidation';

export const dynamic = 'force-dynamic';

const UTM_RE = /^[A-Za-z0-9_\-.]{2,80}$/;
const META_ID_RE = /^[0-9]{5,30}$/;

/** GET — this agency's campaigns. */
export async function GET(req: NextRequest) {
  const access = await requirePartnerSession(req);
  if (!access.ok) return access.response;

  const db = getSupabaseAdminClient() as any;
  const { data, error } = await db
    .from('partner_campaigns')
    .select('id, name, utm_campaign, meta_campaign_id, meta_adset_id, meta_ad_id, status, approved_ceiling_paise, approved_at, created_at')
    .eq('partner_id', access.session.partnerId)
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ success: false, error: 'Could not load campaigns' }, { status: 500 });
  return NextResponse.json({ success: true, campaigns: data || [] });
}

/**
 * POST — propose a campaign { name, utmCampaign, metaCampaignId?, metaAdsetId?, metaAdId? }.
 * It starts as pending_approval; only an admin can approve it or set a ceiling.
 */
export async function POST(req: NextRequest) {
  const access = await requirePartnerSession(req);
  if (!access.ok) return access.response;

  const body = await req.json().catch(() => ({}));
  const name = boundedText(body.name, 120);
  const utmCampaign = typeof body.utmCampaign === 'string' ? body.utmCampaign.trim() : '';
  if (!name) return NextResponse.json({ success: false, error: 'Campaign name is required' }, { status: 400 });
  if (!UTM_RE.test(utmCampaign)) return NextResponse.json({ success: false, error: 'Campaign code may only use letters, numbers, - _ . (2–80 characters)' }, { status: 400 });

  const metaIds: Record<string, string | null> = {};
  for (const [key, column] of [['metaCampaignId', 'meta_campaign_id'], ['metaAdsetId', 'meta_adset_id'], ['metaAdId', 'meta_ad_id']] as const) {
    const v = typeof body[key] === 'string' ? body[key].trim() : '';
    if (v && !META_ID_RE.test(v)) return NextResponse.json({ success: false, error: `${key} must be a numeric Meta id` }, { status: 400 });
    metaIds[column] = v || null;
  }

  const db = getSupabaseAdminClient() as any;
  const { data, error } = await db.from('partner_campaigns').insert({
    partner_id: access.session.partnerId,
    name,
    utm_campaign: utmCampaign,
    ...metaIds,
    status: 'pending_approval',
    created_by: access.session.userId,
  }).select('id, name, utm_campaign, status').single();
  if (error) {
    if (error.code === '23505') return NextResponse.json({ success: false, error: 'You already have a campaign with this code' }, { status: 409 });
    return NextResponse.json({ success: false, error: 'Could not create campaign' }, { status: 500 });
  }
  return NextResponse.json({ success: true, campaign: data });
}
