/* eslint-disable @typescript-eslint/no-explicit-any -- service-role Supabase client; the generated types do not cover the owner-app tables */
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { isMetaSource } from '@/services/marketingSource';
import { settingsFromRow, summarizeProfit, type FinanceSettings, type SaleInput } from '@/services/ownerFinance';

/**
 * Data loaders for the owner app (server only, service role).
 * Every function takes explicit [from, to) bounds.
 */

export type Db = any;
export const ownerDb = (): Db => getSupabaseAdminClient();

export interface SaleRow extends SaleInput {
  orderNo: string | null;
  businessId: string | null;
  businessName: string;
  city: string | null;
  customerId: string | null;
  paidAt: string;
  source: string;
  paymentMethod: string | null;
}

export async function loadFinanceSettings(db: Db): Promise<FinanceSettings> {
  const { data } = await db.from('owner_finance_settings').select('*').eq('id', 1).maybeSingle();
  return settingsFromRow(data);
}

/** auth user id → source ('meta_ads', 'direct'...) for the given auth users. */
export async function sourcesFor(db: Db, authUserIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const ids = [...new Set(authUserIds.filter(Boolean))];
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from('marketing_attributions').select('auth_user_id, source').in('auth_user_id', ids.slice(i, i + 200));
    for (const row of data || []) out.set(row.auth_user_id, row.source);
  }
  return out;
}

/** business owner_id (profile id or auth id) → auth user id. */
export async function authIdsForOwners(db: Db, ownerIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const ids = [...new Set(ownerIds.filter(Boolean))];
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from('profiles').select('id, auth_user_id').in('id', ids.slice(i, i + 200));
    for (const row of data || []) if (row.auth_user_id) out.set(row.id, row.auth_user_id);
  }
  for (const id of ids) if (!out.has(id)) out.set(id, id);
  return out;
}

/** Paid (verified, non-test) orders in [from, to), newest first. */
export async function loadSales(db: Db, from: Date, to: Date): Promise<SaleRow[]> {
  const f = from.toISOString();
  const t = to.toISOString();
  const { data, error } = await db
    .from('sales_orders')
    .select('id, order_no, business_id, customer_id, plan_slug, amount_inr, amount_paise, gateway, channel, payment_method, refunded_paise, verified_at, created_at, is_test')
    .eq('payment_status', 'VERIFIED')
    .or(`and(verified_at.gte.${f},verified_at.lt.${t}),and(verified_at.is.null,created_at.gte.${f},created_at.lt.${t})`)
    .order('created_at', { ascending: false })
    .limit(2000);
  if (error) throw new Error(error.message);
  const rows = (data || []).filter((r: any) => r.is_test !== true);
  if (!rows.length) return [];

  const orderIds = rows.map((r: any) => r.id);
  const bizIds = [...new Set(rows.map((r: any) => r.business_id).filter(Boolean))] as string[];
  const [commissions, businesses, sources] = await Promise.all([
    db.from('partner_commission_entries').select('order_id, amount_paise, entry_type, status').in('order_id', orderIds),
    bizIds.length ? db.from('businesses').select('id, name, city').in('id', bizIds) : Promise.resolve({ data: [] }),
    sourcesFor(db, rows.map((r: any) => r.customer_id)),
  ]);
  const commissionBy = new Map<string, number>();
  for (const c of commissions.data || []) {
    if (c.status === 'reversed') continue;
    commissionBy.set(c.order_id, (commissionBy.get(c.order_id) || 0) + Number(c.amount_paise || 0) / 100);
  }
  const bizBy = new Map<string, { name: string; city: string | null }>((businesses.data || []).map((b: any) => [b.id, b]));

  return rows.map((r: any) => {
    const source = (r.customer_id && sources.get(r.customer_id)) || (r.channel === 'sales' ? 'sales_team' : 'direct');
    const biz = bizBy.get(r.business_id);
    return {
      id: r.id,
      orderNo: r.order_no,
      businessId: r.business_id,
      businessName: biz?.name || 'Customer',
      city: biz?.city || null,
      customerId: r.customer_id,
      amountInr: Number(r.amount_inr ?? Number(r.amount_paise || 0) / 100),
      planSlug: r.plan_slug,
      gateway: r.gateway,
      channel: r.channel,
      paymentMethod: r.payment_method,
      partnerCommissionInr: Math.max(0, commissionBy.get(r.id) || 0),
      refundedInr: Number(r.refunded_paise || 0) / 100,
      fromMeta: isMetaSource(source),
      source,
      paidAt: r.verified_at || r.created_at,
    } satisfies SaleRow;
  });
}

/** Meta + manual ad spend per day in [fromDay, toDay] (YYYY-MM-DD, IST days). */
export async function loadAdSpend(db: Db, fromDay: string, toDayInclusive: string) {
  const { data } = await db.from('ad_spend_daily').select('day, source, spend_inr, link_clicks, impressions, synced_at').gte('day', fromDay).lte('day', toDayInclusive);
  const byDay = new Map<string, number>();
  let total = 0;
  let linkClicks = 0;
  let impressions = 0;
  let lastSync: string | null = null;
  for (const row of data || []) {
    const spend = Number(row.spend_inr || 0);
    total += spend;
    byDay.set(row.day, (byDay.get(row.day) || 0) + spend);
    if (row.source === 'meta') {
      linkClicks += Number(row.link_clicks || 0);
      impressions += Number(row.impressions || 0);
      if (!lastSync || row.synced_at > lastSync) lastSync = row.synced_at;
    }
  }
  return { total: Math.round(total * 100) / 100, byDay, linkClicks, impressions, lastSync, rows: data || [] };
}

export async function loadExpenses(db: Db, fromDay: string, toDayInclusive: string): Promise<number> {
  const { data } = await db.from('owner_expenses').select('amount_inr').gte('spent_on', fromDay).lte('spent_on', toDayInclusive);
  return (data || []).reduce((t: number, r: any) => t + Number(r.amount_inr || 0), 0);
}

export async function profitFor(db: Db, from: Date, to: Date, fromDay: string, toDayInclusive: string, days: number) {
  const [settings, sales, ads, expenses] = await Promise.all([
    loadFinanceSettings(db),
    loadSales(db, from, to),
    loadAdSpend(db, fromDay, toDayInclusive),
    loadExpenses(db, fromDay, toDayInclusive),
  ]);
  const summary = summarizeProfit({ sales, settings, adSpend: ads.total, otherExpenses: expenses, days });
  return { settings, sales, ads, expenses, summary };
}

/** Self-serve previews (businesses made in onboarding, not sales demos) created in [from, to). */
export async function loadPreviews(db: Db, from: Date, to: Date) {
  const { data, error } = await db
    .from('businesses')
    .select('id, name, city, category, owner_id, plan_status, created_at, slug, phone')
    .gte('created_at', from.toISOString())
    .lt('created_at', to.toISOString())
    .order('created_at', { ascending: false })
    .limit(5000);
  if (error) throw new Error(error.message);
  const rows = data || [];
  if (!rows.length) return [];
  const ids = rows.map((b: any) => b.id);
  const { data: demos } = await db.from('sales_demos').select('business_id').in('business_id', ids);
  const demoIds = new Set((demos || []).map((d: any) => d.business_id));
  return rows.filter((b: any) => !demoIds.has(b.id));
}

export async function countRows(query: Promise<{ count: number | null }>): Promise<number> {
  const { count } = await query;
  return count || 0;
}