import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { isUuid } from '@/services/salesValidation';
import { requireAdmin, requireReason, writeAdminAudit } from '@/services/partnerProgram/adminGuard';

export const dynamic = 'force-dynamic';

const STATUSES = ['pending_approval', 'approved', 'active', 'paused', 'rejected', 'ended'];

/** GET — campaigns across agencies (?partnerId=&status=). */
export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;
  const db = getSupabaseAdminClient() as any;
  const partnerId = req.nextUrl.searchParams.get('partnerId');
  const status = req.nextUrl.searchParams.get('status');
  let q = db.from('partner_campaigns').select('*, partners(code, display_name)').order('created_at', { ascending: false }).limit(500);
  if (partnerId && isUuid(partnerId)) q = q.eq('partner_id', partnerId);
  if (status && STATUSES.includes(status)) q = q.eq('status', status);
  const { data, error } = await q;
  if (error) return NextResponse.json({ success: false, error: 'Could not load campaigns' }, { status: 500 });
  return NextResponse.json({ success: true, campaigns: data || [] });
}

/** PATCH — { campaignId, status, approvedCeilingPaise?, reason }. Ceiling needs super admin. */
export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const guard = await requireAdmin(req, { superAdminOnly: body.approvedCeilingPaise !== undefined });
  if (!guard.ok) return guard.response;

  if (!isUuid(body.campaignId)) return NextResponse.json({ success: false, error: 'Valid campaignId is required' }, { status: 400 });
  const reason = requireReason(body.reason);
  if (!reason) return NextResponse.json({ success: false, error: 'A reason (5–1000 characters) is required' }, { status: 400 });

  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) return NextResponse.json({ success: false, error: 'Invalid status' }, { status: 400 });
    update.status = body.status;
  }
  if (body.approvedCeilingPaise !== undefined) {
    if (!(body.approvedCeilingPaise === null || (Number.isInteger(body.approvedCeilingPaise) && body.approvedCeilingPaise >= 0))) {
      return NextResponse.json({ success: false, error: 'approvedCeilingPaise must be whole paise or null' }, { status: 400 });
    }
    update.approved_ceiling_paise = body.approvedCeilingPaise;
  }

  const db = getSupabaseAdminClient() as any;
  const { data: before } = await db.from('partner_campaigns').select('*').eq('id', body.campaignId).maybeSingle();
  if (!before) return NextResponse.json({ success: false, error: 'Campaign not found' }, { status: 404 });

  if ((update.status === 'approved' || update.status === 'active') && !before.approved_at) {
    const { data: adminRow } = await db.from('platform_admins').select('auth_user_id').eq('id', guard.admin.adminId).maybeSingle();
    update.approved_at = new Date().toISOString();
    update.approved_by = adminRow?.auth_user_id ?? null;
  }

  const { data: after, error } = await db.from('partner_campaigns').update(update).eq('id', body.campaignId).select('*').single();
  if (error) return NextResponse.json({ success: false, error: 'Could not update campaign' }, { status: 500 });

  await writeAdminAudit(guard.admin, {
    action: 'PARTNER_CAMPAIGN_UPDATED',
    entityType: 'partner_campaigns',
    entityId: body.campaignId,
    before: { status: before.status, approved_ceiling_paise: before.approved_ceiling_paise },
    after: { status: after.status, approved_ceiling_paise: after.approved_ceiling_paise },
    reason,
  }, req);

  return NextResponse.json({ success: true, campaign: after });
}
