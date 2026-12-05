import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { extractAuthToken, verifySalesStaffAccess } from '@/services/salesAuthService';
import { findPlatformAdmin } from '@/services/staffIdentity';
import { salesCanManageBusiness } from '@/services/clientAccountService';

/**
 * Server-side authorization for routes that act on one business with the
 * service-role client (which bypasses RLS). Every such route must call this.
 */

export type BusinessAccessVia = 'owner' | 'member' | 'platform_admin' | 'sales';

export type BusinessAccessResult =
  | { ok: true; userId: string; via: BusinessAccessVia }
  | { ok: false; response: NextResponse };

const deny = (status: number, error: string): BusinessAccessResult => ({
  ok: false,
  response: NextResponse.json({ success: false, error }, { status }),
});

export async function authorizeBusinessRequest(
  req: Request,
  businessId: string,
  options: { allowSales?: boolean } = {},
): Promise<BusinessAccessResult> {
  const token = extractAuthToken(req);
  if (!token) return deny(401, 'Sign in to continue.');

  const db = getSupabaseAdminClient() as any;
  const { data: { user }, error } = await db.auth.getUser(token);
  if (error || !user) return deny(401, 'Your session has expired. Please sign in again.');

  // Owner / member, by auth id or by the user's profile id(s).
  const ids = new Set<string>([user.id]);
  const { data: profiles } = await db.from('profiles').select('id').eq('auth_user_id', user.id);
  for (const p of profiles || []) if (p?.id) ids.add(p.id);
  const idList = Array.from(ids);

  const [owned, member] = await Promise.all([
    db.from('businesses').select('id').eq('id', businessId).in('owner_id', idList).limit(1),
    db.from('business_members').select('business_id').eq('business_id', businessId).in('user_id', idList).limit(1),
  ]);
  if (owned.data?.length) return { ok: true, userId: user.id, via: 'owner' };
  if (member.data?.length) return { ok: true, userId: user.id, via: 'member' };

  const admin = await findPlatformAdmin(db, user).catch(() => null);
  if (admin && admin.is_active !== false) return { ok: true, userId: user.id, via: 'platform_admin' };

  if (options.allowSales) {
    const session = await verifySalesStaffAccess(token);
    if (session.isAuthenticated && (await salesCanManageBusiness(db, session, businessId))) {
      return { ok: true, userId: user.id, via: 'sales' };
    }
  }

  return deny(403, 'You do not have access to this business.');
}

/** Any signed-in user (customer, sales staff or admin). */
export async function requireSignedInUser(req: Request): Promise<{ ok: true; userId: string } | { ok: false; response: NextResponse }> {
  const token = extractAuthToken(req);
  if (!token) return { ok: false, response: NextResponse.json({ success: false, error: 'Sign in to continue.' }, { status: 401 }) };
  const db = getSupabaseAdminClient() as any;
  const { data: { user }, error } = await db.auth.getUser(token);
  if (error || !user) {
    return { ok: false, response: NextResponse.json({ success: false, error: 'Your session has expired. Please sign in again.' }, { status: 401 }) };
  }
  return { ok: true, userId: user.id };
}
