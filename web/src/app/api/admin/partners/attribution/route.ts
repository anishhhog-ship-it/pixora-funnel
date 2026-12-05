import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { isUuid } from '@/services/salesValidation';
import { requireAdmin } from '@/services/partnerProgram/adminGuard';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/partners/attribution?orderId=<sales_orders.id>
 * Explains exactly why an order is (or is not) attributed to an agency:
 * order -> customer attribution (rule, window, status) -> click (time, UTM,
 * Meta ids, link, campaign) -> event timeline.
 */
export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;

  const orderId = req.nextUrl.searchParams.get('orderId') || '';
  if (!isUuid(orderId)) return NextResponse.json({ success: false, error: 'Valid orderId is required' }, { status: 400 });

  const db = getSupabaseAdminClient() as any;
  const { data: order } = await db
    .from('sales_orders')
    .select('id, order_no, channel, customer_id, business_id, partner_id, attribution_id, attribution_status, attribution_reason, is_test, payment_status, conversion_status, amount_paise, verified_at, created_at, plan_slug')
    .eq('id', orderId)
    .maybeSingle();
  if (!order) return NextResponse.json({ success: false, error: 'Order not found' }, { status: 404 });

  let attribution: any = null;
  let touch: any = null;
  if (order.customer_id) {
    const { data } = await db
      .from('customer_attributions')
      .select('id, partner_id, touch_id, rule, registered_at, attributed_at, first_purchase_deadline, status, status_reason, exception_reason, exception_deadline, settings_version_id, partners(code, display_name, status)')
      .eq('auth_user_id', order.customer_id)
      .maybeSingle();
    attribution = data;
  }
  if (attribution?.touch_id) {
    const { data } = await db
      .from('referral_touches')
      .select('id, created_at, visitor_id, utm_source, utm_medium, utm_campaign, utm_content, utm_term, meta_campaign_id, meta_adset_id, meta_ad_id, fbclid, landing_path, partner_links(id, label), partner_campaigns(id, name, status)')
      .eq('id', attribution.touch_id)
      .maybeSingle();
    touch = data;
  }

  const { data: events } = order.customer_id
    ? await db
        .from('acquisition_events')
        .select('event_type, occurred_at, partner_id, order_id, business_id, properties')
        .eq('auth_user_id', order.customer_id)
        .order('occurred_at', { ascending: true })
        .limit(200)
    : { data: [] };

  const explanation: string[] = [];
  if (order.is_test) explanation.push('Test (sandbox) payment: never commissionable.');
  if (!attribution) explanation.push('No partner attribution was locked for this customer (direct traffic or no eligible click within the window before registration).');
  else {
    explanation.push(`Customer registered ${attribution.registered_at}; attribution locked to ${attribution.partners?.code ?? 'unknown'} by rule "${attribution.rule}" (status: ${attribution.status}${attribution.status_reason ? `, ${attribution.status_reason}` : ''}).`);
    if (touch) explanation.push(`Winning click at ${touch.created_at} (utm_campaign=${touch.utm_campaign ?? '—'}, Meta campaign ${touch.meta_campaign_id ?? '—'}).`);
    explanation.push(`First-purchase deadline: ${attribution.first_purchase_deadline}${attribution.exception_deadline ? ` (admin exception until ${attribution.exception_deadline})` : ''}.`);
  }
  explanation.push(`Order attribution status: ${order.attribution_status ?? 'not evaluated'}${order.attribution_reason ? ` (${order.attribution_reason})` : ''}.`);

  return NextResponse.json({ success: true, order, attribution, touch, events: events || [], explanation });
}
