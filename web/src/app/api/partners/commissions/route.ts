import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { requirePartnerSession } from '@/services/partnerProgram/partnerAuth';
import { loadProgramSettings } from '@/services/partnerProgram/attribution';
import { commissionMonth, tierForSequence } from '@/services/partnerProgram/rules';

export const dynamic = 'force-dynamic';

/**
 * GET — this agency's commission wallet (read-only). Customer details are
 * never exposed: only order number, plan and status.
 */
export async function GET(req: NextRequest) {
  const access = await requirePartnerSession(req);
  if (!access.ok) return access.response;
  const { partnerId } = access.session;
  const db = getSupabaseAdminClient() as any;

  const [{ data: entries }, { data: payouts }, settings] = await Promise.all([
    db.from('partner_commission_entries')
      .select('id, entry_type, status, month_key, month_sequence, rate_bps, commissionable_paise, amount_paise, captured_at, hold_until, reason, payout_id, created_at, sales_orders(order_no, plan_slug)')
      .eq('partner_id', partnerId)
      .order('created_at', { ascending: false })
      .limit(500),
    db.from('partner_payouts')
      .select('id, period_month, gross_commission_paise, gst_on_commission_paise, tds_paise, net_payout_paise, status, method, bank_reference, paid_at, target_payout_date, tds_certificate_status, created_at')
      .eq('partner_id', partnerId)
      .order('created_at', { ascending: false }),
    loadProgramSettings(db).catch(() => null),
  ]);

  const list = entries || [];
  const sumWhere = (pred: (e: any) => boolean) => list.filter(pred).reduce((s: number, e: any) => s + Number(e.amount_paise), 0);
  const thisMonth = commissionMonth(new Date(), settings?.config.timezone || 'Asia/Kolkata');
  const verifiedThisMonth = list.filter((e: any) => e.entry_type === 'accrual' && e.month_key === thisMonth && e.status !== 'reversed').length;
  let currentTier: { rateBps: number; nextSaleNumber: number } | null = null;
  if (settings) {
    const next = verifiedThisMonth + 1;
    currentTier = { rateBps: tierForSequence(next, settings.config.commissionTiers).rateBps, nextSaleNumber: next };
  }

  return NextResponse.json({
    success: true,
    month: thisMonth,
    verifiedSalesThisMonth: verifiedThisMonth,
    currentTier,
    tiers: settings?.config.commissionTiers ?? [],
    holdDays: settings?.config.commissionHoldDays ?? null,
    totals: {
      pendingPaise: sumWhere((e) => e.status === 'pending' || e.status === 'on_hold' || e.status === 'disputed'),
      approvedUnpaidPaise: sumWhere((e) => e.status === 'approved' && !e.payout_id),
      inPayoutPaise: sumWhere((e) => e.status === 'approved' && Boolean(e.payout_id)),
      paidPaise: sumWhere((e) => e.status === 'paid'),
      reversalsPaise: sumWhere((e) => e.entry_type === 'reversal'),
    },
    entries: list.map((e: any) => ({
      id: e.id,
      type: e.entry_type,
      status: e.status,
      month: e.month_key,
      saleNumber: e.month_sequence,
      rateBps: e.rate_bps,
      commissionablePaise: e.commissionable_paise,
      amountPaise: e.amount_paise,
      capturedAt: e.captured_at,
      holdUntil: e.hold_until,
      reason: e.reason,
      orderNo: e.sales_orders?.order_no ?? null,
      plan: e.sales_orders?.plan_slug ?? null,
    })),
    payouts: payouts || [],
  });
}
