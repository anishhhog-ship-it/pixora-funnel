import { getSupabaseAdminClient } from '@/lib/supabase/server';
export { computeWebhookSignature, verifyWebhookSignature, newGatewayOrderId, normalizeIndianPhone } from './cashfreeUtils';
import { confirmOrderAttributionAtPayment, recordAcquisitionEvent } from '@/services/partnerProgram/attribution';
import { accrueCommissionForOrder } from '@/services/partnerProgram/ledger';
import { alertOwners } from '@/services/ownerAlerts';
import { sendMetaPurchase } from '@/services/metaAds';

/**
 * Cashfree Payment Gateway (server only).
 *
 * Trust model:
 * - Prices come from public.commercial_plans on the server, never the browser.
 * - A business is unlocked ONLY after Get Order (server -> Cashfree) reports
 *   order_status PAID for the full amount. Browser redirects and webhooks just
 *   trigger that check; neither is trusted on its own.
 * - Activation runs in the activate_paid_sales_order() SQL function, which
 *   row-locks the order and is idempotent (safe for duplicate webhooks).
 */

type AdminDb = any;

export type CashfreeMode = 'sandbox' | 'production';

export interface CashfreeConfig {
  appId: string;
  secretKey: string;
  mode: CashfreeMode;
  apiVersion: string;
  baseUrl: string;
}

export class CashfreeError extends Error {
  constructor(message: string, public status = 500) {
    super(message);
  }
}

export function getCashfreeConfig(): CashfreeConfig {
  const appId = process.env.CASHFREE_APP_ID || '';
  const secretKey = process.env.CASHFREE_SECRET_KEY || '';
  const mode: CashfreeMode = process.env.CASHFREE_ENV === 'production' ? 'production' : 'sandbox';
  if (!appId || !secretKey) {
    throw new CashfreeError('Online payments are not configured yet. Please contact support.', 503);
  }
  return {
    appId,
    secretKey,
    mode,
    apiVersion: process.env.CASHFREE_API_VERSION || '2025-01-01',
    baseUrl: mode === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg',
  };
}

async function cashfreeFetch<T>(config: CashfreeConfig, path: string, init: { method: 'GET' | 'POST'; body?: unknown; idempotencyKey?: string }): Promise<T> {
  const headers: Record<string, string> = {
    'x-client-id': config.appId,
    'x-client-secret': config.secretKey,
    'x-api-version': config.apiVersion,
    Accept: 'application/json',
  };
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  if (init.idempotencyKey) headers['x-idempotency-key'] = init.idempotencyKey;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(`${config.baseUrl}${path}`, {
      method: init.method,
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
      cache: 'no-store',
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = typeof json?.message === 'string' ? json.message : `Cashfree request failed (${res.status})`;
      console.error('Cashfree API error', { path, status: res.status, code: json?.code, type: json?.type, message });
      throw new CashfreeError(message, res.status >= 500 ? 502 : 400);
    }
    return json as T;
  } catch (err) {
    if (err instanceof CashfreeError) throw err;
    console.error('Cashfree network error', { path, error: (err as Error)?.message });
    throw new CashfreeError('Could not reach the payment gateway. Please try again.', 502);
  } finally {
    clearTimeout(timer);
  }
}

export interface CashfreeOrderEntity {
  cf_order_id?: string | number;
  order_id: string;
  order_amount: number;
  order_currency: string;
  order_status: 'ACTIVE' | 'PAID' | 'EXPIRED' | 'TERMINATED' | 'TERMINATION_REQUESTED' | string;
  payment_session_id?: string;
}

export interface CreateCashfreeOrderInput {
  orderId: string;
  amountPaise: number;
  customerId: string;
  customerPhone: string;
  customerEmail?: string;
  customerName?: string;
  returnUrl: string;
  notifyUrl?: string;
  note?: string;
  tags?: Record<string, string>;
}

export function createCashfreeOrder(config: CashfreeConfig, input: CreateCashfreeOrderInput) {
  const body: Record<string, unknown> = {
    order_id: input.orderId,
    order_amount: Math.round(input.amountPaise) / 100,
    order_currency: 'INR',
    customer_details: {
      customer_id: input.customerId,
      customer_phone: input.customerPhone,
      ...(input.customerEmail ? { customer_email: input.customerEmail } : {}),
      ...(input.customerName && input.customerName.length >= 3 ? { customer_name: input.customerName.slice(0, 100) } : {}),
    },
    order_meta: {
      return_url: input.returnUrl,
      ...(input.notifyUrl ? { notify_url: input.notifyUrl } : {}),
    },
    ...(input.note ? { order_note: input.note.slice(0, 200) } : {}),
    ...(input.tags ? { order_tags: input.tags } : {}),
  };
  return cashfreeFetch<CashfreeOrderEntity>(config, '/orders', { method: 'POST', body, idempotencyKey: undefined });
}

export function getCashfreeOrder(config: CashfreeConfig, orderId: string) {
  return cashfreeFetch<CashfreeOrderEntity>(config, `/orders/${encodeURIComponent(orderId)}`, { method: 'GET' });
}

export type ReconcileOutcome =
  | { state: 'paid'; activation: 'activated' | 'already_active'; businessId: string; slug?: string }
  | { state: 'pending' }
  | { state: 'failed'; reason: string }
  | { state: 'not_found' };

/**
 * Bring our order in line with Cashfree and unlock on success. Idempotent:
 * safe to call from the return page, polling and every webhook retry.
 */
export async function reconcileCashfreeOrder(gatewayOrderId: string, source: 'return' | 'webhook' | 'poll'): Promise<ReconcileOutcome> {
  const db: AdminDb = getSupabaseAdminClient();
  const config = getCashfreeConfig();

  const { data: order, error } = await db
    .from('sales_orders')
    .select('id, business_id, amount_paise, payment_status, conversion_status, gateway_order_id')
    .eq('gateway', 'cashfree')
    .eq('gateway_order_id', gatewayOrderId)
    .maybeSingle();
  if (error) throw new CashfreeError('Could not load the order', 500);
  if (!order) return { state: 'not_found' };

  if (order.payment_status === 'VERIFIED' && order.conversion_status === 'converted') {
    // Idempotent catch-up in case commission accrual failed on an earlier pass.
    await accrueCommissionForOrder(order.id).catch((e) => console.warn('commission accrual retry failed:', (e as Error)?.message));
    return { state: 'paid', activation: 'already_active', businessId: order.business_id };
  }

  const remote = await getCashfreeOrder(config, gatewayOrderId);
  const now = new Date().toISOString();
  const remotePaise = Math.round(Number(remote.order_amount) * 100);

  await db.from('sales_orders')
    .update({ gateway_status: remote.order_status, gateway_last_checked_at: now, updated_at: now })
    .eq('id', order.id);

  if (remote.order_status === 'PAID') {
    if (remote.order_currency !== 'INR' || remotePaise !== Number(order.amount_paise)) {
      console.error('Cashfree amount mismatch', { gatewayOrderId, remotePaise, expected: order.amount_paise });
      await db.from('sales_orders').update({
        verification_reason: `Amount mismatch: gateway ${remotePaise} paise vs order ${order.amount_paise} paise`,
        updated_at: now,
      }).eq('id', order.id);
      return { state: 'failed', reason: 'amount_mismatch' };
    }

    if (order.payment_status !== 'VERIFIED') {
      const payment = await latestSuccessfulPaymentId(config, gatewayOrderId).catch(() => null);
      await db.from('sales_orders').update({
        payment_status: 'VERIFIED',
        verified_at: now,
        verification_reason: `Cashfree order PAID (confirmed via ${source})`,
        transaction_reference: payment || remote.cf_order_id?.toString() || gatewayOrderId,
        gateway_payment_id: payment,
        updated_at: now,
      }).eq('id', order.id).in('payment_status', ['PENDING', 'PENDING_APPROVAL', 'FAILED']);
    }

    const { data: activation, error: rpcError } = await db.rpc('activate_paid_sales_order', { p_order_id: order.id });
    if (rpcError) {
      console.error('activate_paid_sales_order failed', { orderId: order.id, error: rpcError.message });
      // Payment is recorded as VERIFIED; a retry (webhook/poll) will finish activation.
      throw new CashfreeError('Payment received. Activation is being retried.', 500);
    }

    await recordPaidOrderAcquisition(db, order.id, order.business_id, activation?.status === 'already_active');
    return {
      state: 'paid',
      activation: activation?.status === 'already_active' ? 'already_active' : 'activated',
      businessId: order.business_id,
      slug: activation?.slug,
    };
  }

  if (remote.order_status === 'EXPIRED' || remote.order_status === 'TERMINATED') {
    await db.from('sales_orders')
      .update({ payment_status: 'FAILED', verification_reason: `Cashfree order ${remote.order_status}`, updated_at: now })
      .eq('id', order.id)
      .eq('payment_status', 'PENDING');
    return { state: 'failed', reason: remote.order_status.toLowerCase() };
  }

  return { state: 'pending' };
}

async function latestSuccessfulPaymentId(config: CashfreeConfig, gatewayOrderId: string): Promise<string | null> {
  const payments = await cashfreeFetch<Array<{ cf_payment_id?: string | number; payment_status?: string }>>(
    config,
    `/orders/${encodeURIComponent(gatewayOrderId)}/payments`,
    { method: 'GET' },
  );
  const success = (Array.isArray(payments) ? payments : []).find((p) => p.payment_status === 'SUCCESS');
  return success?.cf_payment_id != null ? String(success.cf_payment_id) : null;
}

/** Attribution check at payment time + payment/activation events. Never throws. */
async function recordPaidOrderAcquisition(db: AdminDb, orderId: string, businessId: string, alreadyActive: boolean) {
  try {
    const { data: order } = await db
      .from('sales_orders')
      .select('customer_id, partner_id, attribution_id, verified_at, amount_paise, is_test, customer_attributions(touch_id, referral_touches(campaign_id))')
      .eq('id', orderId)
      .maybeSingle();
    if (!order) return;
    const paidAt = order.verified_at ? new Date(order.verified_at) : new Date();
    await confirmOrderAttributionAtPayment(db, orderId, paidAt);
    // Commission accrual (pending, 14-day hold). Never blocks activation.
    await accrueCommissionForOrder(orderId).catch((e) => console.warn('commission accrual failed:', (e as Error)?.message));

    const common = {
      authUserId: order.customer_id,
      partnerId: order.partner_id,
      touchId: order.customer_attributions?.touch_id ?? null,
      campaignId: order.customer_attributions?.referral_touches?.campaign_id ?? null,
      businessId,
      orderId,
    };
    await recordAcquisitionEvent({ ...common, eventId: `payment_verified:${orderId}`, type: 'payment_verified', properties: { amountPaise: order.amount_paise, isTest: order.is_test } }, db);
    if (!alreadyActive) {
      await recordAcquisitionEvent({ ...common, eventId: `customer_activated:${orderId}`, type: 'customer_activated' }, db);
      // Owner app alert + Meta Conversions API purchase (both free; skipped when not set up).
      if (!order.is_test) {
        const { data: biz } = await db.from('businesses').select('name, city').eq('id', businessId).maybeSingle();
        const amount = Math.round(Number(order.amount_paise || 0) / 100).toLocaleString('en-IN');
        await alertOwners({ title: `New sale ₹${amount}`, body: `${biz?.name || 'A customer'}${biz?.city ? `, ${biz.city}` : ''} just went live.`, screen: 'sales' }, db);
        await db.from('recovery_leads').update({ stage: 'won', updated_at: new Date().toISOString() }).eq('business_id', businessId);
      }
      await sendMetaPurchase(orderId, db);
    }
  } catch (err) {
    console.warn('paid order acquisition tracking failed:', (err as Error)?.message);
  }
}
