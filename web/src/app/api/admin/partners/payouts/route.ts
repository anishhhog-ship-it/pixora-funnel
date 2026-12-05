import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { boundedText, isUuid } from '@/services/salesValidation';
import { requireAdmin, requireReason, writeAdminAudit } from '@/services/partnerProgram/adminGuard';
import { LedgerError, createPayout, transitionPayout } from '@/services/partnerProgram/ledger';

export const dynamic = 'force-dynamic';

const MONTH_RE = /^[0-9]{4}-(0[1-9]|1[0-2])$/;

/** GET ?partnerId=&status= */
export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;
  const db = getSupabaseAdminClient() as any;
  let q = db.from('partner_payouts').select('*, partners(code, display_name)').order('created_at', { ascending: false }).limit(500);
  const partnerId = req.nextUrl.searchParams.get('partnerId');
  if (partnerId && isUuid(partnerId)) q = q.eq('partner_id', partnerId);
  const status = req.nextUrl.searchParams.get('status');
  if (status) q = q.eq('status', status);
  const { data, error } = await q;
  if (error) return NextResponse.json({ success: false, error: 'Could not load payouts' }, { status: 500 });
  return NextResponse.json({ success: true, payouts: data || [] });
}

/** POST — draft a payout { partnerId, periodMonth, tdsApplies, gstInvoiceReceived, gstInvoiceRef?, reason } (super admin). */
export async function POST(req: NextRequest) {
  const guard = await requireAdmin(req, { superAdminOnly: true });
  if (!guard.ok) return guard.response;
  const body = await req.json().catch(() => ({}));
  const reason = requireReason(body.reason);
  if (!isUuid(body.partnerId) || !MONTH_RE.test(body.periodMonth || '')) return NextResponse.json({ success: false, error: 'partnerId and periodMonth (YYYY-MM) are required' }, { status: 400 });
  if (!reason) return NextResponse.json({ success: false, error: 'A reason (5–1000 characters) is required' }, { status: 400 });
  if (typeof body.tdsApplies !== 'boolean') return NextResponse.json({ success: false, error: 'tdsApplies (true/false, as advised by your CA) is required' }, { status: 400 });

  try {
    const result = await createPayout({
      partnerId: body.partnerId,
      periodMonth: body.periodMonth,
      tdsApplies: body.tdsApplies,
      gstInvoiceReceived: Boolean(body.gstInvoiceReceived),
      gstInvoiceRef: boundedText(body.gstInvoiceRef, 80),
      reason,
      actorUserId: guard.admin.authUserId,
    });
    await writeAdminAudit(guard.admin, { action: 'PAYOUT_DRAFTED', entityType: 'partner_payouts', entityId: result.payout.id, after: { gross: result.payout.gross_commission_paise, net: result.payout.net_payout_paise, warnings: result.warnings }, reason }, req);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    if (err instanceof LedgerError) return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    console.error('payout create failed:', err);
    return NextResponse.json({ success: false, error: 'Could not create payout' }, { status: 500 });
  }
}

/** PATCH { payoutId, action: approve|mark_paid|mark_failed|cancel|tds_certificate_issued, reason, method?, bankReference?, paidAt? } (super admin). */
export async function PATCH(req: NextRequest) {
  const guard = await requireAdmin(req, { superAdminOnly: true });
  if (!guard.ok) return guard.response;
  const body = await req.json().catch(() => ({}));
  const reason = requireReason(body.reason);
  const actions = ['approve', 'mark_paid', 'mark_failed', 'cancel', 'tds_certificate_issued'];
  if (!isUuid(body.payoutId) || !actions.includes(body.action)) return NextResponse.json({ success: false, error: 'payoutId and a valid action are required' }, { status: 400 });
  if (!reason) return NextResponse.json({ success: false, error: 'A reason (5–1000 characters) is required' }, { status: 400 });
  if (body.method !== undefined && !['NEFT', 'IMPS'].includes(body.method)) return NextResponse.json({ success: false, error: 'method must be NEFT or IMPS' }, { status: 400 });

  try {
    const result = await transitionPayout({
      payoutId: body.payoutId,
      action: body.action,
      actorUserId: guard.admin.authUserId,
      reason,
      method: body.method,
      bankReference: boundedText(body.bankReference, 80) || undefined,
      paidAt: typeof body.paidAt === 'string' ? body.paidAt : undefined,
    });
    await writeAdminAudit(guard.admin, { action: `PAYOUT_${String(body.action).toUpperCase()}`, entityType: 'partner_payouts', entityId: body.payoutId, after: { ...result, method: body.method, bankReference: body.bankReference }, reason }, req);
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    if (err instanceof LedgerError) return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    console.error('payout transition failed:', err);
    return NextResponse.json({ success: false, error: 'Could not update payout' }, { status: 500 });
  }
}
