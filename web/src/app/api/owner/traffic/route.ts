/* eslint-disable @typescript-eslint/no-explicit-any -- service-role Supabase client; the generated types do not cover the owner-app tables */
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/services/partnerProgram/adminGuard';
import { loadAdSpend, ownerDb } from '@/services/ownerData';
import { istDay, rangeBounds } from '@/services/ownerFinance';
import { META_URL_PARAMETERS, SOURCE_LABEL, type TrafficSource } from '@/services/marketingSource';
import { metaCampaignSpend, metaStatus } from '@/services/metaAds';

export const dynamic = 'force-dynamic';

/**
 * GET /api/owner/traffic?range=30d
 * Where visitors came from, ad campaigns (visits, sign-ups, spend), devices
 * and top landing pages, plus the Meta setup status. Super admin only.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, { superAdminOnly: true });
  if (!auth.ok) return auth.response;
  try {
    const db = ownerDb();
    const r = rangeBounds(req.nextUrl.searchParams.get('range') || '30d');
    const p = { p_from: r.from.toISOString(), p_to: r.to.toISOString() };
    const [counts, campaigns, breakdown, attributions, ads] = await Promise.all([
      db.rpc('owner_visit_counts', p),
      db.rpc('owner_campaign_counts', p),
      db.rpc('owner_visit_breakdown', p),
      db.from('marketing_attributions').select('source, utm_campaign, auth_user_id').gte('signed_up_at', p.p_from).lt('signed_up_at', p.p_to).limit(10000),
      loadAdSpend(db, istDay(r.from), istDay(new Date(r.to.getTime() - 1))),
    ]);
    const metaSpend = await metaCampaignSpend(r.from, new Date(r.to.getTime() - 1)).catch(() => []);

    const signupsByCampaign = new Map<string, number>();
    for (const a of attributions.data || []) {
      if (!a.utm_campaign) continue;
      signupsByCampaign.set(a.utm_campaign, (signupsByCampaign.get(a.utm_campaign) || 0) + 1);
    }
    const spendByName = new Map(metaSpend.map((c) => [c.name.toLowerCase(), c]));

    return NextResponse.json({
      success: true,
      meta: { ...(await metaStatus(db)), urlParameters: META_URL_PARAMETERS, adSpend: ads.total, linkClicks: ads.linkClicks, impressions: ads.impressions },
      sources: (counts.data || [])
        .map((row: any) => ({ source: row.source, label: SOURCE_LABEL[row.source as TrafficSource] || row.source, visits: Number(row.visits), visitors: Number(row.visitors) }))
        .sort((a: any, b: any) => b.visits - a.visits),
      campaigns: (campaigns.data || []).map((row: any) => {
        const spend = spendByName.get(String(row.campaign).toLowerCase());
        return {
          name: row.campaign,
          source: row.source,
          visits: Number(row.visits),
          visitors: Number(row.visitors),
          signups: signupsByCampaign.get(row.campaign) || 0,
          spend: spend?.spend ?? null,
          linkClicks: spend?.linkClicks ?? null,
        };
      }),
      metaCampaigns: metaSpend,
      devices: (breakdown.data || []).filter((x: any) => x.kind === 'device').map((x: any) => ({ label: x.label, visits: Number(x.visits) })),
      pages: (breakdown.data || []).filter((x: any) => x.kind === 'page').map((x: any) => ({ label: x.label, visits: Number(x.visits) })),
    });
  } catch (err) {
    console.error('owner traffic failed:', (err as Error)?.message);
    return NextResponse.json({ success: false, error: 'Could not load traffic. Pull down to try again.' }, { status: 500 });
  }
}