import { createHash } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import {
  CashfreeError,
  getCashfreeConfig,
  reconcileCashfreeOrder,
  verifyWebhookSignature,
} from '@/services/cashfreeService';

export const dynamic = 'force-dynamic';

/**
 * POST /api/payments/cashfree/webhook
 * 1. Verifies x-webhook-signature over the RAW body (HMAC-SHA256, base64).
 * 2. Records the event once in webhook_events (duplicates are acknowledged).
 * 3. Never trusts the payload's payment status: it re-checks the order with
 *    Cashfree via reconcileCashfreeOrder(), which unlocks idempotently.
 * Returns 5xx only when a retry could help (so Cashfree re-sends).
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();

  let config;
  try {
    config = getCashfreeConfig();
  } catch {
    return NextResponse.json({ success: false, error: 'Payments not configured' }, { status: 503 });
  }

  const ok = verifyWebhookSignature(
    config.secretKey,
    req.headers.get('x-webhook-timestamp'),
    req.headers.get('x-webhook-signature'),
    rawBody,
  );
  if (!ok) {
    console.warn('Cashfree webhook rejected: bad signature');
    return NextResponse.json({ success: false, error: 'Invalid signature' }, { status: 401 });
  }

  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON' }, { status: 400 });
  }

  const type = typeof payload?.type === 'string' ? payload.type : 'UNKNOWN';
  const orderId = payload?.data?.order?.order_id;
  const paymentId = payload?.data?.payment?.cf_payment_id;
  const eventId = `cashfree:${type}:${paymentId ?? orderId ?? createHash('sha256').update(rawBody).digest('hex').slice(0, 32)}`;

  const db = getSupabaseAdminClient() as any;

  // Record once. A duplicate delivery of an already-processed event is acked.
  const { error: insertErr } = await db.from('webhook_events').insert({
    event_id: eventId,
    provider: 'cashfree',
    event_type: type,
    payload,
    status: 'pending',
  });
  if (insertErr) {
    if (insertErr.code === '23505') {
      const { data: existing } = await db.from('webhook_events').select('status').eq('event_id', eventId).maybeSingle();
      if (existing?.status === 'processed' || existing?.status === 'ignored') {
        return NextResponse.json({ success: true, duplicate: true });
      }
      // Earlier attempt failed or is still pending: fall through and retry.
    } else {
      console.error('webhook_events insert failed:', insertErr.message);
      return NextResponse.json({ success: false }, { status: 500 });
    }
  }

  const markEvent = (status: 'processed' | 'failed' | 'ignored') =>
    db.from('webhook_events').update({ status, processed_at: new Date().toISOString() }).eq('event_id', eventId);

  if (typeof orderId !== 'string' || !orderId.startsWith('PXCF_')) {
    await markEvent('ignored');
    return NextResponse.json({ success: true, ignored: true });
  }

  try {
    const outcome = await reconcileCashfreeOrder(orderId, 'webhook');
    await markEvent(outcome.state === 'not_found' ? 'ignored' : 'processed');
    return NextResponse.json({ success: true, state: outcome.state });
  } catch (err) {
    await markEvent('failed');
    const status = err instanceof CashfreeError && err.status < 500 ? 200 : 500;
    console.error('Cashfree webhook processing failed:', (err as Error)?.message);
    return NextResponse.json({ success: false }, { status });
  }
}
