import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { requireAdmin, requireReason, writeAdminAudit } from '@/services/partnerProgram/adminGuard';
import { resolveSettingsVersion, validateTiers, type ProgramConfig } from '@/services/partnerProgram/rules';

export const dynamic = 'force-dynamic';

/** GET — current program settings and full version history (admin). */
export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;

  const db = getSupabaseAdminClient() as any;
  const { data, error } = await db
    .from('partner_program_settings_versions')
    .select('id, effective_from, config, reason, created_by, created_at')
    .order('effective_from', { ascending: false });
  if (error) return NextResponse.json({ success: false, error: 'Could not load settings' }, { status: 500 });

  const versions = (data || []).map((v: any) => ({ id: v.id, effectiveFrom: v.effective_from, config: v.config }));
  let currentId: string | null = null;
  try {
    currentId = resolveSettingsVersion(versions, new Date()).id;
  } catch {
    currentId = null;
  }
  return NextResponse.json({ success: true, currentVersionId: currentId, versions: data || [] });
}

function validateConfig(c: any): string[] {
  const errors: string[] = [];
  const nonNegInt = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;
  const nullableNonNegInt = (v: unknown) => v === null || nonNegInt(v);
  if (!Array.isArray(c?.commissionTiers)) errors.push('commissionTiers is required');
  else errors.push(...validateTiers(c.commissionTiers));
  if (c?.tierResetPeriod !== 'calendar_month') errors.push('tierResetPeriod must be calendar_month');
  if (c?.timezone !== 'Asia/Kolkata') errors.push('timezone must be Asia/Kolkata');
  for (const key of ['attributionWindowDays', 'firstPurchaseWindowDays', 'commissionHoldDays', 'customerRefundPeriodDays']) {
    if (!nonNegInt(c?.[key]) || c[key] > 365) errors.push(`${key} must be 0–365 days`);
  }
  for (const key of ['initialAdFundPaise', 'trancheAdFundPaise']) {
    if (!nonNegInt(c?.[key])) errors.push(`${key} must be whole paise`);
  }
  for (const key of ['maxOutstandingAdFundPaise', 'maxAllowedCpaPaise']) {
    if (!nullableNonNegInt(c?.[key])) errors.push(`${key} must be whole paise or null`);
  }
  if (!Number.isInteger(c?.payoutDayOfMonth) || c.payoutDayOfMonth < 1 || c.payoutDayOfMonth > 28) errors.push('payoutDayOfMonth must be 1–28');
  const tax = c?.tax;
  if (!tax || typeof tax !== 'object') errors.push('tax settings are required');
  else {
    for (const key of ['gstOnCommissionRateBps', 'tdsRateBps']) {
      if (!(tax[key] === null || (Number.isInteger(tax[key]) && tax[key] >= 0 && tax[key] <= 10000))) errors.push(`tax.${key} must be 0–10000 bps or null`);
    }
    if (!nullableNonNegInt(tax.tdsAnnualThresholdPaise)) errors.push('tax.tdsAnnualThresholdPaise must be whole paise or null');
    if (!(tax.tdsProvision === null || (typeof tax.tdsProvision === 'string' && tax.tdsProvision.length <= 120))) errors.push('tax.tdsProvision must be text or null');
    if (typeof tax.reviewedByCa !== 'boolean') errors.push('tax.reviewedByCa must be true/false');
  }
  return errors;
}

/**
 * POST — add a new settings version (super admin only). Body:
 * { config, effectiveFrom (ISO, not in the past), reason }
 * Existing versions are never edited; past orders keep their snapshot.
 */
export async function POST(req: NextRequest) {
  const guard = await requireAdmin(req, { superAdminOnly: true });
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => ({}));
  const reason = requireReason(body.reason);
  if (!reason) return NextResponse.json({ success: false, error: 'A reason (5–1000 characters) is required' }, { status: 400 });

  const effectiveFromMs = Date.parse(body.effectiveFrom);
  if (!Number.isFinite(effectiveFromMs) || effectiveFromMs < Date.now() - 60_000) {
    return NextResponse.json({ success: false, error: 'effectiveFrom must be a valid date that is not in the past' }, { status: 400 });
  }

  const errors = validateConfig(body.config);
  if (errors.length) return NextResponse.json({ success: false, error: errors.join('; ') }, { status: 400 });
  const config = body.config as ProgramConfig;

  const db = getSupabaseAdminClient() as any;
  const { data: authUser } = await db.from('platform_admins').select('auth_user_id').eq('id', guard.admin.adminId).maybeSingle();
  const { data, error } = await db.from('partner_program_settings_versions').insert({
    effective_from: new Date(effectiveFromMs).toISOString(),
    config,
    reason,
    created_by: authUser?.auth_user_id || null,
  }).select('id, effective_from').single();
  if (error) return NextResponse.json({ success: false, error: 'Could not save settings' }, { status: 500 });

  await writeAdminAudit(guard.admin, {
    action: 'PARTNER_SETTINGS_VERSION_ADDED',
    entityType: 'partner_program_settings_versions',
    entityId: data.id,
    after: { effectiveFrom: data.effective_from, config },
    reason,
  }, req);

  return NextResponse.json({ success: true, version: data });
}
