import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { isUuid } from '@/services/salesValidation';
import { requireAdmin, requireReason, writeAdminAudit } from '@/services/partnerProgram/adminGuard';
import { LedgerError, approveMonth, changeEntryStatus, postAdjustment, sweepMissingAccruals } from '@/services/partnerProgram/ledger';

export const dynamic = 'force-dynamic';

const MONTH_RE = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
const STATUSES = ['pending', 'on_hold', 'approved', 'paid', 'reversed', 'disputed'];

/** GET ?partnerId=&month=&status= — commission ledger (admin). */
export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;
  const sp = req.nextUrl.searchParams;
  const db = getSupabaseAdminClient() as any;
  let q = db.from('partner_commission_entries')
    .select('*, partners(code, display_name), sales_orders(order_no, amount_paise, refund_status, chargeback_status, verified_at)')
    .order('created_at', { ascending: false })
    .limit(1000);
  if (sp.get('partnerId') && isUuid(sp.get('partnerId'))) q = q.eq('partner_id', sp.get('partnerId'));
  if (sp.get('month') && MONTH_RE.test(sp.get('month')!)) q = q.eq('month_key', sp.get('month'));
  if (sp.get('status') && STATUSES.includes(sp.get('status')!)) q = q.eq('status', sp.get('status'));
  const { data, error } = await q;
  if (error) return NextResponse.json({ success: false, error: 'Could not load commissions' }, { status: 500 });
  return NextResponse.json({ success: true, entries: data || [] });
}

/**
 * POST { action, reason, ... }
 *   approve_month { partnerId, month }            super admin
 *   adjust        { partnerId, month, amountPaise, orderId? }  super admin
 *   hold | release | dispute | reverse { entryId }
 *   sweep                                         re-run missed accruals
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || '');
  const guard = await requireAdmin(req, { superAdminOnly: action === 'approve_month' || action === 'adjust' });
  if (!guard.ok) return guard.response;

  const reason = requireReason(body.reason);
  if (!reason && action !== 'sweep') return NextResponse.json({ success: false, error: 'A reason (5–1000 characters) is required' }, { status: 400 });

  try {
    if (action === 'approve_month') {
      if (!isUuid(body.partnerId) || !MONTH_RE.test(body.month || '')) return NextResponse.json({ success: false, error: 'partnerId and month (YYYY-MM) are required' }, { status: 400 });
      const result = await approveMonth({ partnerId: body.partnerId, monthKey: body.month, actorUserId: guard.admin.authUserId, reason: reason! });
      await writeAdminAudit(guard.admin, { action: 'COMMISSION_MONTH_APPROVED', entityType: 'partners', entityId: body.partnerId, after: { month: body.month, ...result }, reason: reason! }, req);
      return NextResponse.json({ success: true, ...result });
    }
    if (action === 'adjust') {
      if (!isUuid(body.partnerId) || !MONTH_RE.test(body.month || '')) return NextResponse.json({ success: false, error: 'partnerId and month (YYYY-MM) are required' }, { status: 400 });
      const entry = await postAdjustment({ partnerId: body.partnerId, amountPaise: body.amountPaise, monthKey: body.month, reason: reason!, actorUserId: guard.admin.authUserId, orderId: isUuid(body.orderId) ? body.orderId : null });
      await writeAdminAudit(guard.admin, { action: 'COMMISSION_ADJUSTMENT_POSTED', entityType: 'partner_commission_entries', entityId: entry.id, after: { partnerId: body.partnerId, amountPaise: body.amountPaise, month: body.month }, reason: reason! }, req);
      return NextResponse.json({ success: true, entryId: entry.id });
    }
    if (['hold', 'release', 'dispute', 'reverse'].includes(action)) {
      if (!isUuid(body.entryId)) return NextResponse.json({ success: false, error: 'entryId is required' }, { status: 400 });
      const result = await changeEntryStatus({ entryId: body.entryId, action: action as 'hold', reason: reason! });
      await writeAdminAudit(guard.admin, { action: `COMMISSION_${action.toUpperCase()}`, entityType: 'partner_commission_entries', entityId: body.entryId, before: { status: result.from }, after: { status: result.to }, reason: reason! }, req);
      return NextResponse.json({ success: true, ...result });
    }
    if (action === 'sweep') {
      const result = await sweepMissingAccruals();
      return NextResponse.json({ success: true, ...result });
    }
    return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
  } catch (err) {
    if (err instanceof LedgerError) return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    console.error('commission admin action failed:', err);
    return NextResponse.json({ success: false, error: 'Action failed' }, { status: 500 });
  }
}
