/* eslint-disable @typescript-eslint/no-explicit-any -- service-role Supabase client; the generated types do not cover the owner-app tables */
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/services/partnerProgram/adminGuard';
import { countRows, loadPreviews, ownerDb, profitFor, sourcesFor, authIdsForOwners } from '@/services/ownerData';
import { change, daysBetween, istDay, rangeBounds } from '@/services/ownerFinance';
import { metaStatus, syncMetaSpend } from '@/services/metaAds';
import { isMetaSource } from '@/services/marketingSource';

export const dynamic = 'force-dynamic';

const SYNC_EVERY_MS = 3 * 60 * 60 * 1000;

/**
 * GET /api/owner/summary?range=today|yesterday|7d|30d|90d|365d
 * Home screen of the owner app: money, the ad-to-sale funnel, a daily chart
 * and the to-do list. Super admin only.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, { superAdminOnly: true });
  if (!auth.ok) return auth.response;

  try {
    const db = ownerDb();
    const r = rangeBounds(req.nextUrl.searchParams.get('range') || '30d');
    const fromDay = istDay(r.from);
    const toDay = istDay(new Date(r.to.getTime() - 1));
    const prevFromDay = istDay(r.prevFrom);
    const prevToDay = istDay(new Date(r.prevTo.getTime() - 1));
    const status = await metaStatus(db);

    // Keep Meta spend fresh (free API; at most every 3 hours).
    let syncError: string | null = null;
    if (status.adsConnected) {
      const { data: last } = await db.from('ad_spend_daily').select('synced_at').eq('source', 'meta').order('synced_at', { ascending: false }).limit(1).maybeSingle();
      if (!last || Date.now() - Date.parse(last.synced_at) > SYNC_EVERY_MS) {
        await syncMetaSpend(Math.min(Math.max(r.days * 2, 35), 90), db).catch((e: Error) => { syncError = e.message; });
      }
    }

    const [now, prev, visitRows, dailyRows, previews, signups, checkouts, leadsNew, hotOrders, chats, approvals, tickets] = await Promise.all([
      profitFor(db, r.from, r.to, fromDay, toDay, r.days),
      profitFor(db, r.prevFrom, r.prevTo, prevFromDay, prevToDay, r.days),
      db.rpc('owner_visit_counts', { p_from: r.from.toISOString(), p_to: r.to.toISOString() }),
      db.rpc('owner_visit_daily', { p_from: r.from.toISOString(), p_to: r.to.toISOString() }),
      loadPreviews(db, r.from, r.to),
      db.from('marketing_attributions').select('source').gte('signed_up_at', r.from.toISOString()).lt('signed_up_at', r.to.toISOString()).limit(10000),
      db.from('acquisition_events').select('business_id').eq('event_type', 'checkout_started').gte('occurred_at', r.from.toISOString()).lt('occurred_at', r.to.toISOString()).limit(5000),
      countRows(db.from('recovery_leads').select('id', { count: 'exact', head: true }).eq('stage', 'new').not('whatsapp', 'is', null)),
      db.from('sales_orders').select('business_id').eq('gateway', 'cashfree').in('payment_status', ['PENDING', 'FAILED']).gte('created_at', new Date(Date.now() - 14 * 86_400_000).toISOString()).limit(500),
      countRows(db.from('chat_conversations').select('id', { count: 'exact', head: true }).eq('needs_reply', true)),
      countRows(db.from('sales_orders').select('id', { count: 'exact', head: true }).eq('payment_status', 'PENDING_APPROVAL')),
      countRows(db.from('support_tickets').select('id', { count: 'exact', head: true }).in('status', ['open', 'pending', 'new'])),
    ]);

    // Visits by source
    const visits = { total: 0, meta: 0, metaAds: 0, visitors: 0 };
    const bySource: Record<string, { visits: number; signups: number; previews: number; sales: number; revenue: number }> = {};
    const bump = (source: string) => (bySource[source] ||= { visits: 0, signups: 0, previews: 0, sales: 0, revenue: 0 });
    for (const row of visitRows.data || []) {
      const n = Number(row.visits || 0);
      visits.total += n;
      visits.visitors += Number(row.visitors || 0);
      if (isMetaSource(row.source)) visits.meta += n;
      if (row.source === 'meta_ads') visits.metaAds += n;
      bump(row.source).visits += n;
    }
    for (const row of signups.data || []) bump(row.source).signups += 1;

    // Previews and which came from Meta
    const ownerMap = await authIdsForOwners(db, previews.map((p: any) => p.owner_id));
    const previewSources = await sourcesFor(db, [...ownerMap.values()]);
    let previewsMeta = 0;
    for (const p of previews) {
      const src = previewSources.get(ownerMap.get(p.owner_id) || '') || 'direct';
      if (isMetaSource(src)) previewsMeta += 1;
      bump(src).previews += 1;
    }
    for (const sale of now.sales) {
      const b = bump(sale.source);
      b.sales += 1;
      b.revenue += sale.amountInr;
    }

    // Abandoned checkouts: tried to pay in the last 14 days but still not live.
    const hotBizIds = [...new Set((hotOrders.data || []).map((o: any) => o.business_id).filter(Boolean))] as string[];
    let hot = 0;
    if (hotBizIds.length) {
      const { data: stillDraft } = await db.from('businesses').select('id').in('id', hotBizIds).neq('plan_status', 'active');
      hot = (stillDraft || []).length;
    }

    // Daily chart
    const dailyVisits = new Map<string, { visits: number; meta: number }>();
    for (const row of dailyRows.data || []) dailyVisits.set(String(row.day).slice(0, 10), { visits: Number(row.visits || 0), meta: Number(row.meta_visits || 0) });
    const revenueByDay = new Map<string, { revenue: number; sales: number }>();
    for (const sale of now.sales) {
      const d = istDay(sale.paidAt);
      const v = revenueByDay.get(d) || { revenue: 0, sales: 0 };
      v.revenue += sale.amountInr;
      v.sales += 1;
      revenueByDay.set(d, v);
    }
    const previewsByDay = new Map<string, number>();
    for (const p of previews) previewsByDay.set(istDay(p.created_at), (previewsByDay.get(istDay(p.created_at)) || 0) + 1);
    const series = daysBetween(r.from, r.to).map((day) => ({
      day,
      revenue: Math.round(revenueByDay.get(day)?.revenue || 0),
      sales: revenueByDay.get(day)?.sales || 0,
      adSpend: Math.round(now.ads.byDay.get(day) || 0),
      visits: dailyVisits.get(day)?.visits || 0,
      metaVisits: dailyVisits.get(day)?.meta || 0,
      previews: previewsByDay.get(day) || 0,
    }));

    const s = now.summary;
    const p = prev.summary;
    const checkoutBiz = new Set((checkouts.data || []).map((c: any) => c.business_id).filter(Boolean));
    const salesMeta = now.sales.filter((x) => x.fromMeta).length;

    return NextResponse.json({
      success: true,
      range: { key: r.key, from: r.from.toISOString(), to: r.to.toISOString(), days: r.days },
      meta: { ...status, lastSync: now.ads.lastSync, syncError },
      money: {
        revenue: s.revenue,
        netProfit: s.netProfit,
        adSpend: s.adSpend,
        roas: s.roas,
        costPerSale: s.costPerSale,
        avgMargin: s.avgMargin,
        sales: s.sales,
        revenueChange: change(s.revenue, p.revenue),
        profitChange: change(s.netProfit, p.netProfit),
        salesChange: change(s.sales, p.sales),
        adSpendChange: change(s.adSpend, p.adSpend),
      },
      funnel: {
        adClicks: now.ads.linkClicks,
        impressions: now.ads.impressions,
        metaVisits: visits.meta,
        metaAdVisits: visits.metaAds,
        visits: visits.total,
        visitors: visits.visitors,
        signups: (signups.data || []).length,
        signupsMeta: (signups.data || []).filter((x: any) => isMetaSource(x.source)).length,
        previews: previews.length,
        previewsMeta,
        checkouts: checkoutBiz.size,
        sales: s.sales,
        salesMeta,
      },
      sources: Object.entries(bySource)
        .map(([source, v]) => ({ source, ...v, revenue: Math.round(v.revenue) }))
        .sort((a, b) => b.visits + b.previews * 10 - (a.visits + a.previews * 10)),
      series,
      todo: { recoverNew: leadsNew, checkoutsAbandoned: hot, chatsNeedReply: chats, bankApprovals: approvals, openTickets: tickets },
      latestSales: now.sales.slice(0, 5).map((sale) => {
        const m = s.perSale.find((x) => x.id === sale.id);
        return { id: sale.id, business: sale.businessName, city: sale.city, amount: sale.amountInr, margin: m?.margin ?? 0, paidAt: sale.paidAt, source: sale.source, plan: sale.planSlug };
      }),
    });
  } catch (err) {
    console.error('owner summary failed:', (err as Error)?.message);
    return NextResponse.json({ success: false, error: 'Could not load your numbers. Pull down to try again.' }, { status: 500 });
  }
}