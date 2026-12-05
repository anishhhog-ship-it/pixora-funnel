import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { requirePartnerSession } from '@/services/partnerProgram/partnerAuth';

export const dynamic = 'force-dynamic';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://funnel.pixoraautomations.com';

/** GET /api/partners/me — the signed-in agency's own profile (never another's). */
export async function GET(req: NextRequest) {
  const access = await requirePartnerSession(req);
  if (!access.ok) return access.response;
  const { session } = access;

  const db = getSupabaseAdminClient() as any;
  const { data: partner } = await db
    .from('partners')
    .select('code, legal_name, display_name, status, verification_status, funding_status, compliance_status, meta_business_id, meta_ad_account_id, gst_registered, gstin, bank_ifsc, bank_account_last4, bank_verified')
    .eq('id', session.partnerId)
    .single();

  return NextResponse.json({
    success: true,
    member: { role: session.role },
    partner,
    trackingUrl: `${APP_URL}/?partner=${encodeURIComponent(session.partnerCode)}`,
  });
}
