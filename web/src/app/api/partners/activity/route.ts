import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { requirePartnerSession } from '@/services/partnerProgram/partnerAuth';

export const dynamic = 'force-dynamic';

const PERIODS: Record<string, number | null> = { '7d': 7, month: null, all: -1 };

function periodStart(period: string): string | null {
  const days = PERIODS[period];
  if (days === -1) return null;
  if (days) return new Date(Date.now() - days * 86_400_000).toISOString();
  // Calendar month in IST.
  const now = new Date();
  const ist = new Date(now.getTime() + 330 * 60_000);
  const startIst = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 330 * 60_000;
  return new Date(startIst).toISOString();
}

/**
 * GET /api/partners/activity?period=7d|month|all
 * Funnel counts and per-campaign results for the signed-in agency, from first-party
 * records only: clicks (touches), registrations (locked attributions), events, and
 * verified sales (commission accruals, never ad-platform conversions).
 */
export async function GET(req: NextRequest) {
  const access = await requirePartnerSession(req);
  if (!access.ok) return access.response;
  const { partnerId } = access.session;
  const period = req.nextUrl.searchParams.get('period') || 'month';
  if (!(period in PERIODS)) return NextResponse.json({ success: false, error: 'Invalid period' }, { status: 400 });
  const since = periodStart(period);

  const db = getSupabaseAdminClient() as any;
  const count = async (table: string, build: (q: any) => any) => {
    let q = db.from(table).select('id', { count: 'exact', head: true });
    q = build(q);
    const { count: n } = await q;
    return n || 0;
  };
  const withSince = (q: any, column: string) => (since ? q.gte(column, since) : q);

  const eventCount = (type: string) =>
    count('acquisition_events', (q) => withSince(q.eq('partner_id', partnerId).eq('event_type', type), 'occurred_at'));

  const [clicks, registrations, profiles, drafts, checkouts, sales] = await Promise.all([
    count('referral_touches', (q) => withSince(q.eq('partner_id', partnerId), 'created_at')),
    count('customer_attributions', (q) => withSince(q.eq('partner_id', partnerId).neq('status', 'ineligible'), 'registered_at')),
    eventCount('business_profile_created'),
    eventCount('funnel_draft_created'),
    eventCount('checkout_started'),
    count('partner_commission_entries', (q) => withSince(q.eq('partner_id', partnerId).eq('entry_type', 'accrual').neq('status', 'reversed'), 'captured_at')),
  ]);

  // Per-campaign results.
  const { data: campaigns } = await db
    .from('partner_campaigns')
    .select('id, name, utm_campaign, meta_campaign_id, status')
    .eq('partner_id', partnerId)
    .order('created_at', { ascending: false });

  // Map each verified sale to the campaign of the click that won attribution.
  let accrualQuery = db
    .from('partner_commission_entries')
    .select('sales_orders(attribution_id)')
    .eq('partner_id', partnerId)
    .eq('entry_type', 'accrual')
    .neq('status', 'reversed');
  if (since) accrualQuery = accrualQuery.gte('captured_at', since);
  const { data: accruals } = await accrualQuery;
  const attributionIds = Array.from(new Set((accruals || []).map((a: any) => a.sales_orders?.attribution_id).filter(Boolean)));
  const salesByCampaign = new Map<string, number>();
  if (attributionIds.length) {
    const { data: attrs } = await db
      .from('customer_attributions')
      .select('id, referral_touches(campaign_id)')
      .in('id', attributionIds);
    const campaignOfAttribution = new Map<string, string | null>((attrs || []).map((a: any) => [a.id, a.referral_touches?.campaign_id ?? null]));
    for (const a of accruals || []) {
      const cid = campaignOfAttribution.get(a.sales_orders?.attribution_id);
      if (cid) salesByCampaign.set(cid, (salesByCampaign.get(cid) || 0) + 1);
    }
  }

  const campaignRows = await Promise.all((campaigns || []).map(async (c: any) => {
    const [cClicks, spendRows] = await Promise.all([
      count('referral_touches', (q) => withSince(q.eq('partner_id', partnerId).eq('campaign_id', c.id), 'created_at')),
      db.from('partner_spend_reports').select('approved_spend_paise').eq('partner_id', partnerId).eq('campaign_id', c.id).eq('status', 'approved'),
    ]);
    const spendPaise = (spendRows.data || []).reduce((s: number, r: any) => s + Number(r.approved_spend_paise || 0), 0);
    const salesCount = salesByCampaign.get(c.id) || 0;
    return {
      id: c.id,
      name: c.name,
      utmCampaign: c.utm_campaign,
      metaCampaignId: c.meta_campaign_id,
      status: c.status,
      clicks: cClicks,
      spendPaise,
      sales: salesCount,
      cpaPaise: salesCount > 0 ? Math.floor(spendPaise / salesCount) : null,
    };
  }));

  return NextResponse.json({
    success: true,
    period,
    funnel: { clicks, registrations, profiles, drafts, checkouts, sales },
    campaigns: campaignRows,
  });
}
