/* eslint-disable @typescript-eslint/no-explicit-any -- service-role Supabase client; the generated types do not cover the owner-app tables */
import { createHash } from 'crypto';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { GRAPH_VERSION, graphGet, loadMetaConfig } from '@/services/metaConnection';

/**
 * Meta (Facebook/Instagram) ads, all through free Meta APIs (server only).
 *
 * - Ad spend: Marketing API "insights" for your ad account, saved per day in
 *   ad_spend_daily so profit can subtract it. Needs an ad account and a token
 *   with the ads_read permission.
 * - Purchases: Conversions API sends each paid order to your Pixel, matched
 *   with the browser Pixel event by event_id. Needs the Pixel and a
 *   Conversions API token (optional; the browser Pixel works without it).
 *
 * The keys come from the owner app's "Connect Meta" screen or from hosting
 * env vars (see metaConnection.ts). Nothing here runs when neither is set.
 */

type Db = any;

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://funnel.pixoraautomations.com';

export async function metaPixelId(db?: Db): Promise<string> {
  return (await loadMetaConfig(db)).pixelId;
}

export async function metaStatus(db?: Db) {
  const c = await loadMetaConfig(db);
  return {
    adsConnected: Boolean(c.adAccountId && c.token),
    pixelConnected: Boolean(c.pixelId),
    conversionsApi: Boolean(c.pixelId && c.capiToken),
    connectedFrom: c.source,
    adAccountName: c.adAccountName,
    pixelName: c.pixelName,
  };
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

interface InsightRow { date_start: string; spend?: string; impressions?: string; clicks?: string; inline_link_clicks?: string }

/**
 * Pulls daily spend for the last `days` days (default 35) into ad_spend_daily.
 * Returns how many days were saved. Throws a readable error on Meta errors.
 */
export async function syncMetaSpend(days = 35, db: Db = getSupabaseAdminClient()): Promise<{ days: number; currency: string | null }> {
  const config = await loadMetaConfig(db);
  const account = config.adAccountId;
  const token = config.token;
  if (!account || !token) throw new Error('Meta ads are not connected yet. Open More → Connect Meta in the app.');

  const info = await graphGet<{ currency?: string }>(`act_${account}`, { fields: 'currency' }, token).catch(() => ({ currency: undefined }));
  const until = new Date();
  const since = new Date(until.getTime() - (Math.min(Math.max(days, 1), 90) - 1) * 86_400_000);
  const rows: InsightRow[] = [];
  let after = '';
  for (let page = 0; page < 5; page++) {
    const params: Record<string, string> = {
      level: 'account',
      fields: 'spend,impressions,clicks,inline_link_clicks',
      time_increment: '1',
      time_range: JSON.stringify({ since: isoDay(since), until: isoDay(until) }),
      limit: '100',
    };
    if (after) params.after = after;
    const json = await graphGet<{ data?: InsightRow[]; paging?: { cursors?: { after?: string }; next?: string } }>(`act_${account}/insights`, params, token);
    rows.push(...(json.data || []));
    if (!json.paging?.next || !json.paging.cursors?.after) break;
    after = json.paging.cursors.after;
  }

  const now = new Date().toISOString();
  const upserts = rows.map((r) => ({
    day: r.date_start,
    source: 'meta',
    spend_inr: Number(r.spend || 0),
    impressions: Number(r.impressions || 0),
    clicks: Number(r.clicks || 0),
    link_clicks: Number(r.inline_link_clicks || 0),
    synced_at: now,
  }));
  if (upserts.length) {
    const { error } = await db.from('ad_spend_daily').upsert(upserts, { onConflict: 'day,source' });
    if (error) throw new Error(error.message);
  }
  return { days: upserts.length, currency: info.currency || null };
}

export interface CampaignSpend { id: string; name: string; spend: number; impressions: number; linkClicks: number }

/** Spend per campaign between two days (live from Meta, not stored). Empty when not connected. */
export async function metaCampaignSpend(since: Date, until: Date): Promise<CampaignSpend[]> {
  const { adAccountId: account, token } = await loadMetaConfig();
  if (!account || !token) return [];
  const json = await graphGet<{ data?: Array<{ campaign_id?: string; campaign_name?: string; spend?: string; impressions?: string; inline_link_clicks?: string }> }>(
    `act_${account}/insights`,
    {
      level: 'campaign',
      fields: 'campaign_id,campaign_name,spend,impressions,inline_link_clicks',
      time_range: JSON.stringify({ since: isoDay(since), until: isoDay(until) }),
      limit: '50',
    },
    token,
  );
  return (json.data || []).map((r) => ({
    id: r.campaign_id || '',
    name: r.campaign_name || 'Campaign',
    spend: Number(r.spend || 0),
    impressions: Number(r.impressions || 0),
    linkClicks: Number(r.inline_link_clicks || 0),
  })).sort((a, b) => b.spend - a.spend);
}

const sha256 = (v: string) => createHash('sha256').update(v.trim().toLowerCase()).digest('hex');

/**
 * Sends one paid order to Meta as a "Purchase" (Conversions API). Same
 * event_id as the browser Pixel ("purchase:<Cashfree order id>") so Meta counts it once.
 * Never throws.
 */
export async function sendMetaPurchase(orderId: string, db: Db = getSupabaseAdminClient()): Promise<void> {
  const config = await loadMetaConfig(db).catch(() => null);
  const pixel = config?.pixelId || '';
  const token = config?.capiToken || '';
  if (!pixel || !token) return;
  try {
    const { data: order } = await db
      .from('sales_orders')
      .select('id, gateway_order_id, amount_inr, amount_paise, plan_slug, customer_id, verified_at, is_test')
      .eq('id', orderId)
      .maybeSingle();
    if (!order || order.is_test) return;

    const userData: Record<string, unknown> = {};
    if (order.customer_id) {
      userData.external_id = [sha256(order.customer_id)];
      const { data: authUser } = await db.auth.admin.getUserById(order.customer_id).catch(() => ({ data: null }));
      const email = authUser?.user?.email;
      if (email) userData.em = [sha256(email)];
      const { data: attribution } = await db.from('marketing_attributions').select('fbclid, first_visit_at').eq('auth_user_id', order.customer_id).maybeSingle();
      if (attribution?.fbclid) {
        const ts = attribution.first_visit_at ? Date.parse(attribution.first_visit_at) : Date.now();
        userData.fbc = `fb.1.${ts}.${attribution.fbclid}`;
      }
    }

    const value = Number(order.amount_inr ?? (Number(order.amount_paise || 0) / 100));
    const body = {
      data: [{
        event_name: 'Purchase',
        event_time: Math.floor((order.verified_at ? Date.parse(order.verified_at) : Date.now()) / 1000),
        event_id: `purchase:${order.gateway_order_id || order.id}`,
        action_source: 'website',
        event_source_url: `${APP_URL}/payment/return`,
        user_data: userData,
        custom_data: { currency: 'INR', value, content_name: order.plan_slug || 'lifetime_software' },
      }],
    };
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${pixel}/events?access_token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.warn('Meta purchase event not accepted:', res.status);
  } catch (err) {
    console.warn('Meta purchase event failed:', (err as Error)?.message);
  }
}