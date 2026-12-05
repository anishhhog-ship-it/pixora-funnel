import { NextRequest, NextResponse } from 'next/server';
import { isUuid, boundedText } from '@/services/salesValidation';
import { requireAdmin, requireReason, writeAdminAudit } from '@/services/partnerProgram/adminGuard';
import { LedgerError, recordRefundOrChargeback, type RefundKind } from '@/services/partnerProgram/ledger';

export const dynamic = 'force-dynamic';

const KINDS: RefundKind[] = ['refund', 'chargeback_opened', 'chargeback_won', 'chargeback_lost'];

/**
 * POST { orderId, kind, amountPaise, reference, reason }
 * Records a refund/chargeback that happened at the payment gateway and posts
 * the matching commission correction (reversal after approval). The refund
 * itself is issued in the Cashfree dashboard; this keeps our ledgers in sync.
 * Idempotent per (orderId, kind, reference).
 */
export async function POST(req: NextRequest) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => ({}));
  const reason = requireReason(body.reason);
  const reference = boundedText(body.reference, 120);
  if (!isUuid(body.orderId)) return NextResponse.json({ success: false, error: 'orderId is required' }, { status: 400 });
  if (!KINDS.includes(body.kind)) return NextResponse.json({ success: false, error: 'kind must be refund, chargeback_opened, chargeback_won or chargeback_lost' }, { status: 400 });
  if (!reason) return NextResponse.json({ success: false, error: 'A reason (5–1000 characters) is required' }, { status: 400 });
  if (!reference) return NextResponse.json({ success: false, error: 'Gateway refund/dispute reference is required' }, { status: 400 });
  const amountPaise = Number(body.amountPaise ?? 0);
  if (!Number.isInteger(amountPaise) || amountPaise < 0) return NextResponse.json({ success: false, error: 'amountPaise must be whole paise' }, { status: 400 });

  try {
    const result = await recordRefundOrChargeback({
      orderId: body.orderId,
      kind: body.kind,
      amountPaise,
      reference,
      idempotencyKey: `${body.kind}:${body.orderId}:${reference}`,
      reason,
      actorUserId: guard.admin.authUserId,
    });
    if (result.state !== 'duplicate') {
      await writeAdminAudit(guard.admin, { action: `ORDER_${String(body.kind).toUpperCase()}_RECORDED`, entityType: 'sales_orders', entityId: body.orderId, after: { amountPaise, reference, ...result }, reason }, req);
    }
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    if (err instanceof LedgerError) return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    console.error('refund record failed:', err);
    return NextResponse.json({ success: false, error: 'Could not record refund' }, { status: 500 });
  }
}
