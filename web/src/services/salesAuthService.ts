import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { SalesRole } from '@/types/sales';
import { findPlatformAdmin, findSalesStaff } from '@/services/staffIdentity';

export interface SalesSession {
  isAuthenticated: boolean;
  role?: SalesRole;
  staffId?: string;
  email?: string;
  fullName?: string;
  isSuperAdmin?: boolean;
  authUserId?: string;
  /** True only for an active platform_admins row (super_admin/admin). */
  isPlatformAdmin?: boolean;
}

/**
 * Authoritatively verifies whether a user token belongs to an active staff member or Super Admin.
 * Runs strictly server-side using Supabase Admin Client.
 *
 * SECURITY: identity comes from platform_admins / sales_staff rows linked by
 * auth_user_id (see staffIdentity.ts). No hardcoded emails, and an existing
 * staff row is never re-linked to a different auth user.
 */
export async function verifySalesStaffAccess(token: string): Promise<SalesSession> {
  try {
    if (!token) return { isAuthenticated: false };

    const supabase = getSupabaseAdminClient();
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) return { isAuthenticated: false };

    const db = supabase as any;
    const userEmail = (user.email || '').toLowerCase().trim();
    const touch = (id: string) => {
      db.from('sales_staff')
        .update({ last_active_at: new Date().toISOString() })
        .eq('id', id)
        .then(() => {}, () => {});
    };

    // 1. Platform administrators (super_admin / admin) act as sales admins.
    const adminRecord = await findPlatformAdmin(db, user);
    const isPlatformAdmin = Boolean(
      adminRecord &&
      adminRecord.is_active !== false &&
      (adminRecord.role === 'super_admin' || adminRecord.role === 'admin'),
    );

    if (isPlatformAdmin) {
      let staff = await findSalesStaff(db, user);

      if (staff && (staff.role !== 'admin' || staff.status !== 'active')) {
        const { data: promoted } = await db
          .from('sales_staff')
          .update({ role: 'admin', status: 'active', last_active_at: new Date().toISOString() })
          .eq('id', staff.id)
          .eq('auth_user_id', user.id)
          .select('*')
          .maybeSingle();
        staff = promoted || staff;
      } else if (staff) {
        touch(staff.id);
      } else {
        // Auto-provision an admin sales_staff row so conversions, demos and orders work.
        const { data: created } = await db
          .from('sales_staff')
          .insert({
            auth_user_id: user.id,
            email: userEmail || adminRecord.email,
            full_name: adminRecord.full_name || user.user_metadata?.full_name || 'Admin',
            role: 'admin',
            status: 'active',
            last_active_at: new Date().toISOString(),
          })
          .select('*')
          .maybeSingle();
        staff = created || null;
      }

      if (!staff?.id) return { isAuthenticated: false };

      return {
        isAuthenticated: true,
        role: 'admin',
        staffId: staff.id,
        email: userEmail || adminRecord.email,
        fullName: staff.full_name || adminRecord.full_name || 'Admin',
        isSuperAdmin: true,
        isPlatformAdmin: true,
        authUserId: user.id,
      };
    }

    // 2. Regular sales staff: must be an active row linked to this auth user.
    const staffRecord = await findSalesStaff(db, user);
    if (!staffRecord || staffRecord.status !== 'active') {
      return { isAuthenticated: false };
    }
    touch(staffRecord.id);

    return {
      isAuthenticated: true,
      role: staffRecord.role as SalesRole,
      staffId: staffRecord.id,
      email: staffRecord.email,
      fullName: staffRecord.full_name,
      isSuperAdmin: staffRecord.role === 'admin',
      authUserId: user.id,
    };
  } catch (err) {
    console.error('verifySalesStaffAccess error:', err);
    return { isAuthenticated: false };
  }
}

/**
 * Extracts Bearer token from incoming Request header or cookies
 */
export function extractAuthToken(req: Request): string {
  const authHeader = req.headers.get('authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.substring(7).trim();
    if (bearer) return bearer;
  }

  // Fallback to cookie if Bearer header is missing
  const cookieHeader = req.headers.get('cookie') || '';
  if (cookieHeader) {
    const match = cookieHeader.match(/sb-[a-zA-Z0-9_-]+-auth-token=([^;]+)/);
    if (match) {
      try {
        const decoded = decodeURIComponent(match[1]);
        if (decoded.startsWith('base64-')) {
          const jsonStr = Buffer.from(decoded.substring(7), 'base64').toString('utf8');
          const parsed = JSON.parse(jsonStr);
          if (parsed && (parsed.access_token || parsed[0])) {
            return parsed.access_token || parsed[0];
          }
        } else {
          const parsed = JSON.parse(decoded);
          if (parsed && (parsed.access_token || parsed[0])) {
            return parsed.access_token || parsed[0];
          }
        }
      } catch {
        // ignore cookie parse error
      }
    }
  }

  return '';
}
