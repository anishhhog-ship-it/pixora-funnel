/**
 * Server helpers for linking a signed-in user to their `profiles` row.
 * A profile has its own id; `profiles.auth_user_id` is the login id, and
 * `businesses.owner_id` / `business_members.user_id` reference the profile id.
 * Older rows may hold the login id directly, so lookups accept both.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- service-role client; generated types do not cover these tables
type Db = any;

interface AuthUser {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

/** The login id plus every profile id linked to it. */
export async function ownerIdsFor(db: Db, authUserId: string): Promise<string[]> {
  const ids = new Set<string>([authUserId]);
  const { data } = await db.from('profiles').select('id').eq('auth_user_id', authUserId);
  for (const row of data || []) if (row?.id) ids.add(row.id);
  return Array.from(ids);
}

/** The user's profile id, creating the profile if the sign-up trigger has not. */
export async function ensureOwnerProfile(db: Db, user: AuthUser): Promise<string> {
  const find = async () => (await db.from('profiles').select('id').eq('auth_user_id', user.id).maybeSingle()).data?.id as string | undefined;
  const existing = await find();
  if (existing) return existing;

  const email = (user.email || '').toLowerCase().trim();
  const meta = user.user_metadata || {};
  const fullName = String(meta.full_name || meta.name || (email ? email.split('@')[0] : 'Business Owner'));
  const { data, error } = await db.from('profiles').insert({ auth_user_id: user.id, email: email || null, full_name: fullName }).select('id').single();
  if (data?.id) return data.id;

  // Another request may have created it at the same moment.
  const raced = await find();
  if (raced) return raced;
  throw new Error(error?.message || 'Profile could not be created');
}

/** Ids of businesses the user owns or is a member of. */
export async function businessIdsFor(db: Db, ownerIds: string[]): Promise<string[]> {
  const [owned, member] = await Promise.all([
    db.from('businesses').select('id').in('owner_id', ownerIds),
    db.from('business_members').select('business_id').in('user_id', ownerIds),
  ]);
  if (owned.error) throw new Error(owned.error.message);
  if (member.error) throw new Error(member.error.message);
  const ids = new Set<string>();
  for (const row of owned.data || []) if (row?.id) ids.add(row.id);
  for (const row of member.data || []) if (row?.business_id) ids.add(row.business_id);
  return Array.from(ids);
}
