import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { extractAuthToken } from '@/services/salesAuthService';
import { verifyAdminAccess } from '@/services/adminService';

export interface AdminActor {
  adminId: string;
  /** auth.users id of the admin (for created_by / approved_by columns). */
  authUserId: string | null;
  email: string;
  role: 'super_admin' | 'admin' | 'support_agent';
}

type Result = { ok: true; admin: AdminActor } | { ok: false; response: NextResponse };

/** Platform admin check. Financial configuration requires super_admin. */
export async function requireAdmin(req: Request, options: { superAdminOnly?: boolean } = {}): Promise<Result> {
  const session = await verifyAdminAccess(extractAuthToken(req));
  if (!session.isAdmin || !session.adminId || !session.role) {
    return { ok: false, response: NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 }) };
  }
  if (session.role === 'support_agent' || (options.superAdminOnly && session.role !== 'super_admin')) {
    return { ok: false, response: NextResponse.json({ success: false, error: 'Only a super admin can do this.' }, { status: 403 }) };
  }
  const { data: row } = await (getSupabaseAdminClient() as any)
    .from('platform_admins').select('auth_user_id').eq('id', session.adminId).maybeSingle();
  return { ok: true, admin: { adminId: session.adminId, authUserId: row?.auth_user_id ?? null, email: session.email || '', role: session.role } };
}

/** Append an admin audit record. Throws if it cannot be written (fail closed). */
export async function writeAdminAudit(
  admin: AdminActor,
  entry: { action: string; entityType: string; entityId: string; before?: unknown; after?: unknown; reason: string },
  req?: Request,
) {
  const db = getSupabaseAdminClient() as any;
  const { error } = await db.from('admin_audit_logs').insert({
    admin_user_id: admin.adminId,
    admin_email: admin.email || 'unknown',
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId,
    before_state: entry.before ?? null,
    after_state: { ...(entry.after && typeof entry.after === 'object' ? entry.after : { value: entry.after ?? null }), reason: entry.reason },
    request_ip: req?.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null,
    user_agent: req?.headers.get('user-agent')?.slice(0, 300) || null,
  });
  if (error) throw new Error(`Audit log write failed: ${error.message}`);
}

/** Mandatory reason for any privileged change. */
export function requireReason(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const reason = value.trim();
  return reason.length >= 5 && reason.length <= 1000 ? reason : null;
}
