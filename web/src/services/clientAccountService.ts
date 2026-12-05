import { randomInt } from 'crypto';
import type { SalesSession } from '@/services/salesAuthService';

/**
 * Server-only helpers for sales-driven client account provisioning.
 *
 * SECURITY: sales staff can create logins for the businesses they sell, but they
 * must never be able to reset the password of (and so take over) an account
 * that belongs to a platform admin, a sales staff member, or a customer of a
 * different business.
 */

type AdminDb = any;

export interface AuthUserMatch {
  id: string;
  email: string;
}

/** Escape a value for use inside a PostgREST/SQL ILIKE pattern. */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** Cryptographically random initial password (never a shared default). */
export function generateClientPassword(length = 14): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const symbols = '!@#$%*?';
  let out = '';
  for (let i = 0; i < length - 2; i += 1) out += alphabet[randomInt(alphabet.length)];
  out += symbols[randomInt(symbols.length)];
  out += String(randomInt(10));
  return out;
}

/** Finds an auth user by exact (case-insensitive) email across every page. */
export async function findAuthUserByEmail(db: AdminDb, email: string): Promise<AuthUserMatch | null> {
  const target = email.toLowerCase().trim();
  const perPage = 1000;
  for (let page = 1; page <= 100; page += 1) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage });
    if (error) throw new Error(`Unable to inspect user directory: ${error.message}`);
    const users: Array<{ id: string; email?: string | null }> = data?.users || [];
    const match = users.find((u) => (u.email || '').toLowerCase().trim() === target);
    if (match) return { id: match.id, email: target };
    if (users.length < perPage) return null;
  }
  return null;
}

/** True when the auth user (or that email) is a platform admin or sales staff. */
export async function isPrivilegedAccount(db: AdminDb, userId: string, email: string): Promise<boolean> {
  const emailPattern = escapeLikePattern(email.toLowerCase().trim());
  const checks = await Promise.all([
    db.from('platform_admins').select('id').eq('auth_user_id', userId).limit(1),
    db.from('platform_admins').select('id').ilike('email', emailPattern).limit(1),
    db.from('sales_staff').select('id').eq('auth_user_id', userId).limit(1),
    db.from('sales_staff').select('id').ilike('email', emailPattern).limit(1),
  ]);
  // Fail closed: if a lookup errors we cannot prove the account is safe.
  if (checks.some((res: any) => res.error)) return true;
  return checks.some((res: any) => Array.isArray(res.data) && res.data.length > 0);
}

/** Business ids the user owns or is a member of (by auth id or profile id). */
export async function linkedBusinessIds(db: AdminDb, userId: string): Promise<Set<string>> {
  const ids = new Set<string>([userId]);
  const { data: profiles } = await db.from('profiles').select('id').eq('auth_user_id', userId);
  for (const p of profiles || []) if (p?.id) ids.add(p.id);
  const idList = Array.from(ids);

  const [owned, memberships] = await Promise.all([
    db.from('businesses').select('id').in('owner_id', idList),
    db.from('business_members').select('business_id').in('user_id', idList),
  ]);
  const result = new Set<string>();
  for (const b of owned.data || []) if (b?.id) result.add(b.id);
  for (const m of memberships.data || []) if (m?.business_id) result.add(m.business_id);
  return result;
}

/** A salesperson may only act on businesses they demoed or sold. */
export async function salesCanManageBusiness(db: AdminDb, session: SalesSession, businessId: string): Promise<boolean> {
  if (session.role === 'admin' || session.role === 'sales_manager') return true;
  if (!session.staffId) return false;

  const [orders, demos] = await Promise.all([
    db.from('sales_orders').select('id').eq('business_id', businessId).eq('sales_staff_id', session.staffId).limit(1),
    db.from('sales_demos').select('id').eq('business_id', businessId).eq('created_by', session.staffId).limit(1),
  ]);
  return Boolean((orders.data && orders.data.length) || (demos.data && demos.data.length));
}

export type ExistingAccountDecision =
  | { allowed: true }
  | { allowed: false; reason: string };

/**
 * Decide whether sales staff may reset the password of an existing account and
 * link it to `businessId`.
 */
export async function canResetExistingClient(
  db: AdminDb,
  user: AuthUserMatch,
  businessId: string,
): Promise<ExistingAccountDecision> {
  if (await isPrivilegedAccount(db, user.id, user.email)) {
    return { allowed: false, reason: 'This email belongs to a Pixora staff or admin account and cannot be used for a client login.' };
  }
  const linked = await linkedBusinessIds(db, user.id);
  for (const id of linked) {
    if (id !== businessId) {
      return { allowed: false, reason: 'This email already has a Pixora account for another business. Ask an admin to link it, or use a different email.' };
    }
  }
  return { allowed: true };
}
