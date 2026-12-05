import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { requireAdmin, writeAdminAudit } from '@/services/partnerProgram/adminGuard';
import { inAudience, parseAudience, parseBroadcast, type BroadcastAudience } from '@/services/broadcastAudience';

export const dynamic = 'force-dynamic';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- service-role client; generated types do not cover these tables
type Db = any;

const MAX_BUSINESSES = 5000;
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

interface Recipient { id: string; name: string; owner_id: string }

async function findRecipients(db: Db, audience: BroadcastAudience): Promise<Recipient[]> {
  let query = db.from('businesses').select('id,name,owner_id,category,city,plan_status,created_at').not('owner_id', 'is', null).limit(MAX_BUSINESSES);
  if (audience.plan === 'live') query = query.eq('plan_status', 'active');
  if (audience.plan === 'preview') query = query.eq('plan_status', 'draft');
  if (audience.joinedWithinDays > 0) query = query.gte('created_at', new Date(Date.now() - audience.joinedWithinDays * 86_400_000).toISOString());
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data || []).filter((row: Recipient & { category: string | null; city: string | null; plan_status: string | null; created_at: string | null }) => inAudience(row, audience));
}

/** Sends to Expo's free push service in batches of 100. Removes tokens of uninstalled apps. */
async function sendPush(db: Db, tokens: string[], title: string, body: string, link: string) {
  let sent = 0;
  let failed = 0;
  const dead: string[] = [];
  const headers: Record<string, string> = { Accept: 'application/json', 'Content-Type': 'application/json' };
  if (process.env.EXPO_ACCESS_TOKEN) headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
  for (let i = 0; i < tokens.length; i += 100) {
    const batch = tokens.slice(i, i + 100);
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(batch.map((to) => ({ to, title, body, sound: 'default', data: link ? { link } : {} }))),
        signal: AbortSignal.timeout(15000),
      });
      const json = await res.json().catch(() => null);
      const tickets: Array<{ status: string; details?: { error?: string } }> = json?.data || [];
      tickets.forEach((t, idx) => {
        if (t.status === 'ok') sent += 1;
        else {
          failed += 1;
          if (t.details?.error === 'DeviceNotRegistered') dead.push(batch[idx]);
        }
      });
      if (!tickets.length) failed += batch.length;
    } catch {
      failed += batch.length;
    }
  }
  if (dead.length) await db.from('push_tokens').delete().in('token', dead);
  return { sent, failed };
}

/**
 * GET /api/admin/broadcasts?list=1          → recent broadcasts
 * GET /api/admin/broadcasts?category=&city=&plan=&days=  → audience size preview
 */
export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;
  const db = getSupabaseAdminClient() as Db;
  const params = req.nextUrl.searchParams;

  if (params.get('list')) {
    const { data, error } = await db.from('broadcasts').select('id,title,message,link,audience,business_count,push_sent,push_failed,created_by_email,created_at').order('created_at', { ascending: false }).limit(30);
    if (error) return NextResponse.json({ success: false, error: 'Could not load broadcasts.' }, { status: 500 });
    return NextResponse.json({ success: true, broadcasts: data || [] });
  }

  const audience = parseAudience({ category: params.get('category'), city: params.get('city'), plan: params.get('plan'), joinedWithinDays: params.get('days') });
  try {
    const recipients = await findRecipients(db, audience);
    const ownerIds = Array.from(new Set(recipients.map((r) => r.owner_id)));
    let devices = 0;
    if (ownerIds.length) {
      const { data: profiles } = await db.from('profiles').select('auth_user_id').in('id', ownerIds);
      const authIds = (profiles || []).map((p: { auth_user_id: string | null }) => p.auth_user_id).filter(Boolean);
      if (authIds.length) {
        const { count } = await db.from('push_tokens').select('id', { count: 'exact', head: true }).in('auth_user_id', authIds).neq('app', 'admin');
        devices = count || 0;
      }
    }
    return NextResponse.json({ success: true, count: recipients.length, devices, sample: recipients.slice(0, 5).map((r) => r.name) });
  } catch {
    return NextResponse.json({ success: false, error: 'Could not count the audience.' }, { status: 500 });
  }
}

/** POST /api/admin/broadcasts  { title, message, link?, audience } → inbox message + app push to every match. */
export async function POST(req: NextRequest) {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return NextResponse.json({ success: false, error: 'Not allowed.' }, { status: 403 });
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;

  const parsed = parseBroadcast(await req.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ success: false, error: parsed.error }, { status: 400 });
  const { title, message, link, audience } = parsed.value;
  const db = getSupabaseAdminClient() as Db;

  try {
    const recipients = await findRecipients(db, audience);
    if (!recipients.length) return NextResponse.json({ success: false, error: 'No businesses match this audience.' }, { status: 400 });

    // In-app inbox (dashboard bell and the app)
    const rows = recipients.map((r) => ({ business_id: r.id, user_id: r.owner_id, type: 'admin_broadcast', title, message, link: link || null }));
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await db.from('notifications').insert(rows.slice(i, i + 500));
      if (error) throw new Error(error.message);
    }

    // Phone push for owners who installed the app
    const ownerIds = Array.from(new Set(recipients.map((r) => r.owner_id)));
    const { data: profiles } = await db.from('profiles').select('auth_user_id').in('id', ownerIds);
    const authIds = (profiles || []).map((p: { auth_user_id: string | null }) => p.auth_user_id).filter(Boolean);
    const { data: tokenRows } = authIds.length ? await db.from('push_tokens').select('token').in('auth_user_id', authIds).neq('app', 'admin') : { data: [] };
    const tokens = Array.from(new Set((tokenRows || []).map((t: { token: string }) => t.token)));
    const push = tokens.length ? await sendPush(db, tokens as string[], title, message, link) : { sent: 0, failed: 0 };

    const { data: saved } = await db.from('broadcasts').insert({
      created_by: guard.admin.adminId,
      created_by_email: guard.admin.email,
      title, message, link: link || null, audience,
      business_count: recipients.length,
      push_sent: push.sent,
      push_failed: push.failed,
    }).select('id').single();

    await writeAdminAudit(guard.admin, {
      action: 'broadcast_sent',
      entityType: 'broadcast',
      entityId: saved?.id || 'unknown',
      after: { title, audience, businesses: recipients.length, push: push },
      reason: 'Targeted notification',
    }, req).catch(() => undefined);

    return NextResponse.json({ success: true, businesses: recipients.length, pushSent: push.sent, pushFailed: push.failed });
  } catch (error) {
    console.error('Broadcast failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ success: false, error: 'The broadcast could not be sent. Please try again.' }, { status: 500 });
  }
}
