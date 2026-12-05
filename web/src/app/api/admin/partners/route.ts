import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { boundedText, isUuid } from '@/services/salesValidation';
import { requireAdmin, requireReason, writeAdminAudit } from '@/services/partnerProgram/adminGuard';

export const dynamic = 'force-dynamic';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PARTNER_STATUSES = ['applied', 'approved', 'active', 'paused', 'suspended', 'terminated'] as const;
const FUNDING_STATUSES = ['not_started', 'active', 'on_hold', 'paused'] as const;
const VERIFICATION_STATUSES = ['pending', 'verified', 'rejected'] as const;
const COMPLIANCE_STATUSES = ['pending', 'compliant', 'warning', 'non_compliant'] as const;

const PUBLIC_COLUMNS =
  'id, code, legal_name, display_name, contact_name, contact_email, contact_phone, city, status, verification_status, funding_status, compliance_status, meta_business_id, meta_ad_account_id, gst_registered, gstin, bank_ifsc, bank_account_last4, bank_verified, max_outstanding_fund_paise, max_allowed_cpa_paise, campaign_ceiling_paise, notes, approved_at, created_at, updated_at';

/** GET /api/admin/partners — all agencies (admin). */
export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;

  const db = getSupabaseAdminClient() as any;
  const status = req.nextUrl.searchParams.get('status');
  let query = db.from('partners').select(`${PUBLIC_COLUMNS}, partner_members(id, email, full_name, role, status)`).order('created_at', { ascending: false });
  if (status && (PARTNER_STATUSES as readonly string[]).includes(status)) query = query.eq('status', status);

  const { data, error } = await query;
  if (error) return NextResponse.json({ success: false, error: 'Could not load partners' }, { status: 500 });
  return NextResponse.json({ success: true, partners: data || [] });
}

async function nextPartnerCode(db: any): Promise<string> {
  const { data } = await db.from('partners').select('code').order('code', { ascending: false }).limit(50);
  const max = (data || []).reduce((m: number, row: { code: string }) => {
    const n = Number(String(row.code).replace(/^PX/, ''));
    return Number.isFinite(n) && n > m ? n : m;
  }, 0);
  return `PX${String(max + 1).padStart(3, '0')}`;
}

/** POST /api/admin/partners — create an agency and invite its owner. */
export async function POST(req: NextRequest) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => ({}));
  const legalName = boundedText(body.legalName, 200);
  const displayName = boundedText(body.displayName, 120) || legalName;
  const contactEmail = boundedText(body.contactEmail, 320)?.toLowerCase();
  const ownerEmail = boundedText(body.ownerEmail, 320)?.toLowerCase() || contactEmail;
  const ownerName = boundedText(body.ownerName, 160);
  const reason = requireReason(body.reason) || 'Agency onboarded by admin';

  if (!legalName || !displayName) return NextResponse.json({ success: false, error: 'Agency legal name is required' }, { status: 400 });
  if (!contactEmail || !EMAIL_RE.test(contactEmail)) return NextResponse.json({ success: false, error: 'Valid contact email is required' }, { status: 400 });
  if (!ownerEmail || !EMAIL_RE.test(ownerEmail)) return NextResponse.json({ success: false, error: 'Valid owner login email is required' }, { status: 400 });

  const db = getSupabaseAdminClient() as any;

  let partner: any = null;
  for (let attempt = 0; attempt < 5 && !partner; attempt += 1) {
    const code = await nextPartnerCode(db);
    const { data, error } = await db.from('partners').insert({
      code,
      legal_name: legalName,
      display_name: displayName,
      contact_name: boundedText(body.contactName, 160) || ownerName,
      contact_email: contactEmail,
      contact_phone: boundedText(body.contactPhone, 40),
      city: boundedText(body.city, 80),
      meta_business_id: boundedText(body.metaBusinessId, 40),
      meta_ad_account_id: boundedText(body.metaAdAccountId, 40),
      status: 'applied',
      created_by: null,
    }).select(PUBLIC_COLUMNS).single();
    if (!error) partner = data;
    else if (error.code !== '23505') {
      console.error('partner insert failed:', error.message);
      return NextResponse.json({ success: false, error: 'Could not create partner' }, { status: 500 });
    }
  }
  if (!partner) return NextResponse.json({ success: false, error: 'Could not allocate a partner code, try again' }, { status: 409 });

  const { error: memberErr } = await db.from('partner_members').insert({
    partner_id: partner.id,
    email: ownerEmail,
    full_name: ownerName,
    role: 'owner',
    status: 'invited',
  });
  if (memberErr) console.error('partner owner invite failed:', memberErr.message);

  await writeAdminAudit(guard.admin, {
    action: 'PARTNER_CREATED',
    entityType: 'partners',
    entityId: partner.id,
    after: { code: partner.code, legalName, ownerEmail },
    reason,
  }, req);

  return NextResponse.json({
    success: true,
    partner,
    invite: {
      email: ownerEmail,
      note: 'The owner signs up or signs in at /login with this email; the invite links once the email is confirmed.',
    },
  });
}

/**
 * PATCH /api/admin/partners — change an agency's status or limits.
 * Body: { partnerId, reason, status?, fundingStatus?, verificationStatus?,
 *         complianceStatus?, maxOutstandingFundPaise?, maxAllowedCpaPaise?,
 *         campaignCeilingPaise?, metaBusinessId?, metaAdAccountId?, notes? }
 * Financial limits require super_admin.
 */
export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const touchesMoney = ['maxOutstandingFundPaise', 'maxAllowedCpaPaise', 'campaignCeilingPaise', 'fundingStatus', 'bankVerified', 'gstRegistered', 'gstin', 'bankIfsc', 'bankAccountLast4'].some((k) => k in body);
  const guard = await requireAdmin(req, { superAdminOnly: touchesMoney });
  if (!guard.ok) return guard.response;

  const partnerId = typeof body.partnerId === 'string' ? body.partnerId : '';
  if (!isUuid(partnerId)) return NextResponse.json({ success: false, error: 'Valid partnerId is required' }, { status: 400 });
  const reason = requireReason(body.reason);
  if (!reason) return NextResponse.json({ success: false, error: 'A reason (5–1000 characters) is required' }, { status: 400 });

  const update: Record<string, unknown> = {};
  const pickEnum = (key: string, column: string, allowed: readonly string[]) => {
    if (body[key] === undefined) return null;
    if (!allowed.includes(body[key])) return `${key} is invalid`;
    update[column] = body[key];
    return null;
  };
  const pickPaise = (key: string, column: string) => {
    if (body[key] === undefined) return null;
    if (body[key] === null) { update[column] = null; return null; }
    if (!Number.isInteger(body[key]) || body[key] < 0) return `${key} must be a non-negative whole number of paise`;
    update[column] = body[key];
    return null;
  };
  const errors = [
    pickEnum('status', 'status', PARTNER_STATUSES),
    pickEnum('fundingStatus', 'funding_status', FUNDING_STATUSES),
    pickEnum('verificationStatus', 'verification_status', VERIFICATION_STATUSES),
    pickEnum('complianceStatus', 'compliance_status', COMPLIANCE_STATUSES),
    pickPaise('maxOutstandingFundPaise', 'max_outstanding_fund_paise'),
    pickPaise('maxAllowedCpaPaise', 'max_allowed_cpa_paise'),
    pickPaise('campaignCeilingPaise', 'campaign_ceiling_paise'),
  ].filter(Boolean);
  if (errors.length) return NextResponse.json({ success: false, error: errors.join('; ') }, { status: 400 });
  if (body.metaBusinessId !== undefined) update.meta_business_id = boundedText(body.metaBusinessId, 40);
  if (body.metaAdAccountId !== undefined) update.meta_ad_account_id = boundedText(body.metaAdAccountId, 40);
  if (body.notes !== undefined) update.notes = boundedText(body.notes, 2000);
  if (body.bankVerified !== undefined) {
    if (typeof body.bankVerified !== 'boolean') return NextResponse.json({ success: false, error: 'bankVerified must be true/false' }, { status: 400 });
    update.bank_verified = body.bankVerified;
  }
  if (body.gstRegistered !== undefined) {
    if (typeof body.gstRegistered !== 'boolean') return NextResponse.json({ success: false, error: 'gstRegistered must be true/false' }, { status: 400 });
    update.gst_registered = body.gstRegistered;
  }
  if (body.gstin !== undefined) {
    const gstin = typeof body.gstin === 'string' ? body.gstin.trim().toUpperCase() : '';
    if (gstin && !/^[0-9]{2}[A-Z0-9]{13}$/.test(gstin)) return NextResponse.json({ success: false, error: 'GSTIN must be 15 characters' }, { status: 400 });
    update.gstin = gstin || null;
  }
  if (body.bankIfsc !== undefined) {
    const ifsc = typeof body.bankIfsc === 'string' ? body.bankIfsc.trim().toUpperCase() : '';
    if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) return NextResponse.json({ success: false, error: 'IFSC looks invalid' }, { status: 400 });
    update.bank_ifsc = ifsc || null;
  }
  if (body.bankAccountLast4 !== undefined) {
    const last4 = typeof body.bankAccountLast4 === 'string' ? body.bankAccountLast4.trim() : '';
    if (last4 && !/^[0-9]{4}$/.test(last4)) return NextResponse.json({ success: false, error: 'Enter the last 4 digits of the account' }, { status: 400 });
    update.bank_account_last4 = last4 || null;
  }
  if (!Object.keys(update).length) return NextResponse.json({ success: false, error: 'Nothing to change' }, { status: 400 });

  const db = getSupabaseAdminClient() as any;
  const { data: before } = await db.from('partners').select(PUBLIC_COLUMNS).eq('id', partnerId).maybeSingle();
  if (!before) return NextResponse.json({ success: false, error: 'Partner not found' }, { status: 404 });

  if (update.status === 'approved' && !before.approved_at) update.approved_at = new Date().toISOString();

  const { data: after, error } = await db.from('partners').update(update).eq('id', partnerId).select(PUBLIC_COLUMNS).single();
  if (error) return NextResponse.json({ success: false, error: 'Could not update partner' }, { status: 500 });

  await writeAdminAudit(guard.admin, {
    action: 'PARTNER_UPDATED',
    entityType: 'partners',
    entityId: partnerId,
    before: Object.fromEntries(Object.keys(update).map((k) => [k, before[k]])),
    after: update,
    reason,
  }, req);

  return NextResponse.json({ success: true, partner: after });
}
