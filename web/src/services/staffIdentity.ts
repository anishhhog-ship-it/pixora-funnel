import { escapeLikePattern } from '@/services/clientAccountService';

/**
 * Resolves platform-admin and sales-staff records for an authenticated user.
 *
 * SECURITY:
 * - The authoritative link is `auth_user_id`. There is no hardcoded admin email.
 * - An invited row (auth_user_id still NULL) may be claimed by email only when
 *   the user's email is CONFIRMED by Supabase Auth, and only that exact email
 *   (wildcards escaped). The row is then linked to the user's id permanently,
 *   so a row already linked to someone else can never be claimed.
 */

type AdminDb = any;

interface AuthUserLike {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
}

async function resolveLinkedRow(
  db: AdminDb,
  table: 'platform_admins' | 'sales_staff',
  user: AuthUserLike,
): Promise<any | null> {
  const { data: linked, error } = await db
    .from(table)
    .select('*')
    .eq('auth_user_id', user.id)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`${table} lookup failed: ${error.message}`);
  if (linked) return linked;

  const email = (user.email || '').toLowerCase().trim();
  if (!email || !user.email_confirmed_at) return null;

  const { data: invited, error: inviteErr } = await db
    .from(table)
    .select('*')
    .is('auth_user_id', null)
    .ilike('email', escapeLikePattern(email))
    .limit(1)
    .maybeSingle();
  if (inviteErr) throw new Error(`${table} invite lookup failed: ${inviteErr.message}`);
  if (!invited) return null;

  // Claim atomically: only succeeds while the row is still unlinked.
  const { data: claimed, error: claimErr } = await db
    .from(table)
    .update({ auth_user_id: user.id })
    .eq('id', invited.id)
    .is('auth_user_id', null)
    .select('*')
    .maybeSingle();
  if (claimErr) throw new Error(`${table} claim failed: ${claimErr.message}`);
  return claimed || null;
}

export function findPlatformAdmin(db: AdminDb, user: AuthUserLike) {
  return resolveLinkedRow(db, 'platform_admins', user);
}

export function findSalesStaff(db: AdminDb, user: AuthUserLike) {
  return resolveLinkedRow(db, 'sales_staff', user);
}
