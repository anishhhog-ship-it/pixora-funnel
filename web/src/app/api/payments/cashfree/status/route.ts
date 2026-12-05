import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { authorizeBusinessRequest } from '@/services/businessAuthorization';
import { CashfreeError, reconcileCashfreeOrder } from '@/services/cashfreeService';

export const dynamic = 'force-dynamic';

/**
 * GET /api/payments/cashfree/status?orderId=PXCF_...
 * Called by the return page (and its polling). Re-checks the order with
 * Cashfree server-side and unlocks the business when it is PAID.
 */
export async function GET(req: NextRequest) {
  const orderId = (req.nextUrl.searchParams.get('orderId') || '').trim();
  if (!/^PXCF_[A-Z0-9]{8,40}$/.test(orderId)) {
    return NextResponse.json({ success: false, error: 'Invalid order reference.' }, { status: 400 });
  }

  try {
    const db = getSupabaseAdminClient() as any;
    const { data: order } = await db
      .from('sales_orders')
      .select('business_id, plan_snapshot, amount_paise')
      .eq('gateway', 'cashfree')
      .eq('gateway_order_id', orderId)
      .maybeSingle();
    if (!order?.business_id) {
      return NextResponse.json({ success: false, error: 'Order not found.' }, { status: 404 });
    }

    const access = await authorizeBusinessRequest(req, order.business_id);
    if (!access.ok) return access.response;

    const outcome = await reconcileCashfreeOrder(orderId, 'poll');
    const { data: business } = await db.from('businesses').select('slug, name').eq('id', order.business_id).maybeSingle();

    return NextResponse.json({
      success: true,
      state: outcome.state,
      reason: outcome.state === 'failed' ? outcome.reason : undefined,
      planName: order.plan_snapshot?.name || null,
      amountPaise: order.amount_paise,
      business: business ? { slug: business.slug, name: business.name } : null,
    });
  } catch (err) {
    if (err instanceof CashfreeError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error('cashfree status error:', err);
    return NextResponse.json({ success: false, error: 'Could not check the payment. Please refresh in a moment.' }, { status: 500 });
  }
}
