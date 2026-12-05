import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { extractAuthToken } from '@/services/salesAuthService';
import { escapeLikePattern } from '@/services/clientAccountService';

/**
 * Server-side partner (agency) session. Every /api/partners/* route must use
 * this and filter by the returned partnerId — never a partner id from the
 * request. Agency A can therefore never read Agency B's data.
 */

export interface PartnerSession {
  userId: string;
  memberId: string;
  partnerId: string;
  partnerCode: string;
  role: 'owner' | 'member';
  partnerStatus: string;
}

const LOGIN_ALLOWED_STATUSES = new Set(['approved', 'active', 'paused']);

type Result = { ok: true; session: PartnerSession } | { ok: false; response: NextResponse };

const deny = (status: number, error: string): Result => ({
  ok: false,
  response: NextResponse.json({ success: false, error }, { status }),
});

export async function requirePartnerSession(req: Request, options: { ownerOnly?: boolean } = {}): Promise<Result> {
  const token = extractAuthToken(req);
  if (!token) return deny(401, 'Sign in to continue.');

  const db = getSupabaseAdminClient() as any;
  const { data: { user }, error } = await db.auth.getUser(token);
  if (error || !user) return deny(401, 'Your session has expired. Please sign in again.');

  let { data: member } = await db
    .from('partner_members')
    .select('id, partner_id, role, status')
    .eq('auth_user_id', user.id)
    .maybeSingle();

  // Claim an invite: only with a Supabase-confirmed email, exact match, and
  // only while the invite is still unlinked.
  if (!member && user.email && user.email_confirmed_at) {
    const { data: invite } = await db
      .from('partner_members')
      .select('id')
      .is('auth_user_id', null)
      .eq('status', 'invited')
      .ilike('email', escapeLikePattern(user.email.toLowerCase().trim()))
      .limit(1)
      .maybeSingle();
    if (invite) {
      const { data: claimed } = await db
        .from('partner_members')
        .update({ auth_user_id: user.id, status: 'active', updated_at: new Date().toISOString() })
        .eq('id', invite.id)
        .is('auth_user_id', null)
        .select('id, partner_id, role, status')
        .maybeSingle();
      member = claimed || null;
    }
  }

  if (!member || member.status !== 'active') return deny(403, 'This account is not linked to an active partner agency.');
  if (options.ownerOnly && member.role !== 'owner') return deny(403, 'Only the agency owner can do this.');

  const { data: partner } = await db
    .from('partners')
    .select('id, code, status')
    .eq('id', member.partner_id)
    .maybeSingle();
  if (!partner || !LOGIN_ALLOWED_STATUSES.has(partner.status)) {
    return deny(403, 'Your partner agency is not active. Contact Pixora support.');
  }

  return {
    ok: true,
    session: {
      userId: user.id,
      memberId: member.id,
      partnerId: partner.id,
      partnerCode: partner.code,
      role: member.role,
      partnerStatus: partner.status,
    },
  };
}
