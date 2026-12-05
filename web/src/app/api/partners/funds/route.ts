import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { requirePartnerSession } from '@/services/partnerProgram/partnerAuth';
import { loadProgramSettings } from '@/services/partnerProgram/attribution';
import { LedgerError, fundSummary, trancheEligibility } from '@/services/partnerProgram/ledger';
import { boundedText, isUuid } from '@/services/salesValidation';

export const dynamic = 'force-dynamic';

const EVIDENCE_EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'application/pdf': 'pdf' };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** GET — this agency's ad-fund wallet (separate from commission). */
export async function GET(req: NextRequest) {
  const access = await requirePartnerSession(req);
  if (!access.ok) return access.response;
  const { partnerId } = access.session;
  const db = getSupabaseAdminClient() as any;
  try {
    const [summary, eligibility, requests, reports, entries] = await Promise.all([
      fundSummary(partnerId, db),
      trancheEligibility(partnerId, db),
      db.from('partner_fund_requests').select('id, kind, requested_paise, approved_paise, status, note, decision_reason, decided_at, created_at').eq('partner_id', partnerId).order('created_at', { ascending: false }),
      db.from('partner_spend_reports').select('id, campaign_id, period_start, period_end, reported_spend_paise, approved_spend_paise, status, review_reason, created_at, partner_campaigns(name)').eq('partner_id', partnerId).order('created_at', { ascending: false }),
      db.from('partner_fund_entries').select('entry_type, amount_paise, reference, reason, created_at').eq('partner_id', partnerId).order('created_at', { ascending: false }),
    ]);
    return NextResponse.json({
      success: true,
      summary,
      nextTranche: { eligibleForReview: eligibility.eligibleForReview, blockers: eligibility.blockers, cpaPaise: eligibility.cpaPaise },
      requests: requests.data || [],
      spendReports: reports.data || [],
      entries: entries.data || [],
    });
  } catch (err) {
    if (err instanceof LedgerError) return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    return NextResponse.json({ success: false, error: 'Could not load wallet' }, { status: 500 });
  }
}

/**
 * POST { action, ... }
 *   request_funds  { amountPaise, note? }           (≤ configured tranche; admin decides)
 *   evidence_upload { contentType }                  -> signed upload URL in the private bucket
 *   submit_spend   { campaignId?, periodStart, periodEnd, reportedSpendPaise, evidencePaths[], notes? }
 * Partners can only submit; they can never approve, disburse or edit amounts.
 */
export async function POST(req: NextRequest) {
  const access = await requirePartnerSession(req);
  if (!access.ok) return access.response;
  const { partnerId, userId, partnerStatus } = access.session;
  const db = getSupabaseAdminClient() as any;
  const body = await req.json().catch(() => ({}));

  if (body.action === 'request_funds') {
    if (partnerStatus !== 'active') return NextResponse.json({ success: false, error: 'Your agency must be active to request funds.' }, { status: 403 });
    const { config } = await loadProgramSettings(db);
    const amount = Number(body.amountPaise);
    if (!Number.isInteger(amount) || amount <= 0 || amount > config.trancheAdFundPaise) {
      return NextResponse.json({ success: false, error: `Request between ₹0.01 and ₹${(config.trancheAdFundPaise / 100).toLocaleString('en-IN')}` }, { status: 400 });
    }
    const { data, error } = await db.from('partner_fund_requests').insert({
      partner_id: partnerId,
      kind: 'tranche',
      requested_paise: amount,
      status: 'requested',
      note: boundedText(body.note, 500),
      requested_by: userId,
    }).select('id, status').single();
    if (error) {
      if (error.code === '23505') return NextResponse.json({ success: false, error: 'You already have an open funding request.' }, { status: 409 });
      return NextResponse.json({ success: false, error: 'Could not submit request' }, { status: 500 });
    }
    return NextResponse.json({ success: true, request: data });
  }

  if (body.action === 'evidence_upload') {
    const ext = EVIDENCE_EXT[String(body.contentType || '')];
    if (!ext) return NextResponse.json({ success: false, error: 'Upload a PNG, JPG, WEBP or PDF' }, { status: 400 });
    const path = `${partnerId}/${crypto.randomUUID()}.${ext}`;
    const { data, error } = await db.storage.from('partner-evidence').createSignedUploadUrl(path);
    if (error) return NextResponse.json({ success: false, error: 'Could not prepare upload' }, { status: 500 });
    return NextResponse.json({ success: true, path, token: data.token, signedUrl: data.signedUrl });
  }

  if (body.action === 'submit_spend') {
    const reported = Number(body.reportedSpendPaise);
    if (!Number.isInteger(reported) || reported < 0) return NextResponse.json({ success: false, error: 'Enter the spend in whole paise' }, { status: 400 });
    if (!DATE_RE.test(body.periodStart || '') || !DATE_RE.test(body.periodEnd || '') || body.periodEnd < body.periodStart) {
      return NextResponse.json({ success: false, error: 'Enter a valid reporting period' }, { status: 400 });
    }
    const paths: string[] = Array.isArray(body.evidencePaths) ? body.evidencePaths : [];
    if (!paths.length || paths.length > 10 || paths.some((p) => typeof p !== 'string' || !p.startsWith(`${partnerId}/`) || p.includes('..'))) {
      return NextResponse.json({ success: false, error: 'Attach 1–10 Ads Manager screenshots or invoices' }, { status: 400 });
    }
    let campaignId: string | null = null;
    if (body.campaignId) {
      if (!isUuid(body.campaignId)) return NextResponse.json({ success: false, error: 'Invalid campaign' }, { status: 400 });
      const { data: c } = await db.from('partner_campaigns').select('id').eq('id', body.campaignId).eq('partner_id', partnerId).maybeSingle();
      if (!c) return NextResponse.json({ success: false, error: 'Campaign not found' }, { status: 404 });
      campaignId = c.id;
    }
    const { data, error } = await db.from('partner_spend_reports').insert({
      partner_id: partnerId,
      campaign_id: campaignId,
      period_start: body.periodStart,
      period_end: body.periodEnd,
      reported_spend_paise: reported,
      evidence_paths: paths,
      notes: boundedText(body.notes, 1000),
      submitted_by: userId,
    }).select('id, status').single();
    if (error) return NextResponse.json({ success: false, error: 'Could not submit spend report' }, { status: 500 });
    return NextResponse.json({ success: true, report: data });
  }

  return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
}
