import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { requireSignedInUser } from '@/services/businessAuthorization';
import { isExpoPushToken } from '@/services/broadcastAudience';

export const dynamic = 'force-dynamic';

/** POST /api/mobile/push-token { token, platform } — the Pixora app saves where to send alerts and offers. */
export async function POST(req: NextRequest) {
  const signedIn = await requireSignedInUser(req);
  if (!signedIn.ok) return signedIn.response;

  const body = await req.json().catch(() => null);
  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  const platform = body?.platform === 'ios' ? 'ios' : 'android';
  if (!isExpoPushToken(token)) return NextResponse.json({ success: false, error: 'Invalid push token.' }, { status: 400 });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- push_tokens is not in the generated types
  const db = getSupabaseAdminClient() as any;
  const { error } = await db.from('push_tokens').upsert(
    { token, platform, auth_user_id: signedIn.userId, last_seen_at: new Date().toISOString() },
    { onConflict: 'token' },
  );
  if (error) return NextResponse.json({ success: false, error: 'Could not save this device.' }, { status: 500 });
  return NextResponse.json({ success: true });
}
