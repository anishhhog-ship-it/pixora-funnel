import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/services/partnerProgram/adminGuard';
import { ownerDb } from '@/services/ownerData';
import { isExpoPushToken } from '@/services/broadcastAudience';

export const dynamic = 'force-dynamic';

/** POST /api/owner/push-token { token, platform } — the owner app's phone, for sale alerts. */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, { superAdminOnly: true });
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => ({}));
  const token = typeof body.token === 'string' ? body.token.trim() : '';
  if (!isExpoPushToken(token) || !auth.admin.authUserId) return NextResponse.json({ success: false, error: 'Invalid token' }, { status: 400 });
  const platform = body.platform === 'ios' ? 'ios' : 'android';
  const { error } = await ownerDb().from('push_tokens').upsert(
    { auth_user_id: auth.admin.authUserId, token, platform, app: 'admin', last_seen_at: new Date().toISOString() },
    { onConflict: 'token' },
  );
  if (error) return NextResponse.json({ success: false, error: 'Could not save' }, { status: 500 });
  return NextResponse.json({ success: true });
}
