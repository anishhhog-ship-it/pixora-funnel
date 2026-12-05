import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { boundedText, isUuid } from '@/services/salesValidation';
import { requireAdmin, requireReason, writeAdminAudit } from '@/services/partnerProgram/adminGuard';
import {
  LedgerError,
  decideFundRequest,
  disburseFundRequest,
  fundSummary,
  grantInitialAdvance,
  recordFundEntry,
  reviewSpendReport,
  trancheEligibility,
} from '@/services/partnerProgram/ledger';

export const dynamic = 'force-dynamic';

/** GET ?partnerId= — ad-fund wallet for one agency: summary, eligibility, requests, spend reports, ledger. */
export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;
  const partnerId = req.nextUrl.searchParams.get('partnerId') || '';
  const db = getSupabaseAdminClient() as any;

  if (!isUuid(partnerId)) {
    const { data } = await db.from('partner_fund_requests').select('*, partners(code, display_name)').in('status', ['requested', 'eligible', 'approved', 'partially_approved']).order('created_at');
    const { data: spend } = await db.from('partner_spend_reports').select('*, partners(code, display_name)').in('status', ['submitted', 'needs_info']).order('created_at');
    return NextResponse.json({ success: true, openRequests: data || [], pendingSpendReports: spend || [] });
  }

  try {
    const [summary, eligibility, requests, reports, entries] = await Promise.all([
      fundSummary(partnerId, db),
      trancheEligibility(partnerId, db),
      db.from('partner_fund_requests').select('*').eq('partner_id', partnerId).order('created_at', { ascending: false }),
      db.from('partner_spend_reports').select('*, partner_campaigns(name, utm_campaign)').eq('partner_id', partnerId).order('created_at', { ascending: false }),
      db.from('partner_fund_entries').select('*').eq('partner_id', partnerId).order('created_at', { ascending: false }),
    ]);
    return NextResponse.json({ success: true, summary, eligibility, requests: requests.data || [], spendReports: reports.data || [], entries: entries.data || [] });
  } catch (err) {
    if (err instanceof LedgerError) return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    return NextResponse.json({ success: false, error: 'Could not load wallet' }, { status: 500 });
  }
}

/**
 * POST { action, reason, ... } — every action is super-admin only and audited.
 *   grant_initial { partnerId, amountPaise? }
 *   decide        { requestId, decision: approve|partial|reject, approvedPaise? }
 *   disburse      { requestId, reference }
 *   review_spend  { reportId, decision: approve|reject|needs_info, approvedSpendPaise? }
 *   record_entry  { partnerId, type: unused_returned|rollover|adjustment, amountPaise, reference? }
 *   evidence_url  { reportId, path }  -> short-lived signed URL to view evidence
 */
export async function POST(req: NextRequest) {
  const guard = await requireAdmin(req, { superAdminOnly: true });
  if (!guard.ok) return guard.response;
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || '');
  const reason = requireReason(body.reason);
  if (!reason && action !== 'evidence_url') return NextResponse.json({ success: false, error: 'A reason (5–1000 characters) is required' }, { status: 400 });
  const actor = guard.admin.authUserId;

  try {
    let result: unknown;
    let entityId = '';
    switch (action) {
      case 'grant_initial':
        if (!isUuid(body.partnerId)) throw new LedgerError('partnerId is required');
        result = await grantInitialAdvance({ partnerId: body.partnerId, amountPaise: body.amountPaise, reason: reason!, actorUserId: actor });
        entityId = body.partnerId;
        break;
      case 'decide':
        if (!isUuid(body.requestId) || !['approve', 'partial', 'reject'].includes(body.decision)) throw new LedgerError('requestId and decision are required');
        result = await decideFundRequest({ requestId: body.requestId, decision: body.decision, approvedPaise: body.approvedPaise, reason: reason!, actorUserId: actor });
        entityId = body.requestId;
        break;
      case 'disburse': {
        const reference = boundedText(body.reference, 120);
        if (!isUuid(body.requestId) || !reference) throw new LedgerError('requestId and bank reference are required');
        result = await disburseFundRequest({ requestId: body.requestId, reference, reason: reason!, actorUserId: actor });
        entityId = body.requestId;
        break;
      }
      case 'review_spend':
        if (!isUuid(body.reportId) || !['approve', 'reject', 'needs_info'].includes(body.decision)) throw new LedgerError('reportId and decision are required');
        result = await reviewSpendReport({ reportId: body.reportId, decision: body.decision, approvedSpendPaise: body.approvedSpendPaise, reason: reason!, actorUserId: actor });
        entityId = body.reportId;
        break;
      case 'record_entry':
        if (!isUuid(body.partnerId) || !['unused_returned', 'rollover', 'adjustment'].includes(body.type)) throw new LedgerError('partnerId and type are required');
        result = await recordFundEntry({ partnerId: body.partnerId, type: body.type, amountPaise: Number(body.amountPaise), reference: boundedText(body.reference, 120), reason: reason!, actorUserId: actor });
        entityId = body.partnerId;
        break;
      case 'evidence_url': {
        if (!isUuid(body.reportId) || typeof body.path !== 'string') throw new LedgerError('reportId and path are required');
        const db = getSupabaseAdminClient() as any;
        const { data: report } = await db.from('partner_spend_reports').select('evidence_paths').eq('id', body.reportId).maybeSingle();
        if (!report?.evidence_paths?.includes(body.path)) throw new LedgerError('Evidence file not found on this report', 404);
        const { data: signed, error } = await db.storage.from('partner-evidence').createSignedUrl(body.path, 300);
        if (error) throw new LedgerError('Could not open evidence file', 500);
        return NextResponse.json({ success: true, url: signed.signedUrl, expiresInSeconds: 300 });
      }
      default:
        throw new LedgerError('Unknown action');
    }
    await writeAdminAudit(guard.admin, { action: `AD_FUND_${action.toUpperCase()}`, entityType: 'ad_fund', entityId, after: { body: { ...body, reason: undefined }, result }, reason: reason! }, req);
    return NextResponse.json({ success: true, result });
  } catch (err) {
    if (err instanceof LedgerError) return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    console.error('ad fund action failed:', err);
    return NextResponse.json({ success: false, error: 'Action failed' }, { status: 500 });
  }
}
