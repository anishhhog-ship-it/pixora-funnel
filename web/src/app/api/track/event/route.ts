import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { extractAuthToken } from '@/services/salesAuthService';
import {
  attributionContextForUser,
  readAttributionCookies,
  recordAcquisitionEvent,
} from '@/services/partnerProgram/attribution';

export const dynamic = 'force-dynamic';

const CLIENT_EVENTS = new Set(['signup_started', 'funnel_preview_opened', 'checkout_started', 'business_profile_created', 'funnel_draft_created']);
// Once-per-business events: keyed by business id, require a verified owner.
const PER_BUSINESS_EVENTS = new Set(['business_profile_created', 'funnel_draft_created']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/track/event  { type, clientEventId (uuid), businessId?, path? }
 * Only browser-originated funnel events are accepted; per-business events are
 * recorded once per business and only for its verified owner. Partner and
 * visitor come from the signed cookies / the signed-in user, never the body.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const type = typeof body.type === 'string' ? body.type : '';
  const clientEventId = typeof body.clientEventId === 'string' ? body.clientEventId : '';
  if (!CLIENT_EVENTS.has(type) || !UUID_RE.test(clientEventId)) {
    return NextResponse.json({ success: false }, { status: 400 });
  }

  const db = getSupabaseAdminClient() as any;
  const { visitorId, touchId } = readAttributionCookies(req);

  let userId: string | null = null;
  const token = extractAuthToken(req);
  if (token) {
    const { data: { user } } = await db.auth.getUser(token).catch(() => ({ data: { user: null } }));
    userId = user?.id ?? null;
  }
  if (!visitorId && !userId) return NextResponse.json({ success: true, recorded: false });

  let partnerId: string | null = null;
  let campaignId: string | null = null;
  let eventTouchId: string | null = null;
  if (userId) {
    const ctx = await attributionContextForUser(db, userId);
    partnerId = ctx.partnerId;
    campaignId = ctx.campaignId;
    eventTouchId = ctx.touchId;
  }
  if (!partnerId && touchId) {
    const { data: touch } = await db.from('referral_touches').select('partner_id, campaign_id').eq('id', touchId).maybeSingle();
    partnerId = touch?.partner_id ?? null;
    campaignId = touch?.campaign_id ?? null;
    eventTouchId = touch ? touchId : null;
  }

  // A business id is only kept if the signed-in user can see it is theirs;
  // otherwise it is dropped (events never grant or prove anything).
  let businessId: string | null = null;
  if (userId && typeof body.businessId === 'string' && UUID_RE.test(body.businessId)) {
    const ids = [userId];
    const { data: profiles } = await db.from('profiles').select('id').eq('auth_user_id', userId);
    for (const p of profiles || []) if (p?.id) ids.push(p.id);
    const { data: owned } = await db.from('business_members').select('business_id').eq('business_id', body.businessId).in('user_id', ids).limit(1);
    const { data: ownedDirect } = await db.from('businesses').select('id').eq('id', body.businessId).in('owner_id', ids).limit(1);
    if (owned?.length || ownedDirect?.length) businessId = body.businessId;
  }

  if (PER_BUSINESS_EVENTS.has(type) && !businessId) {
    return NextResponse.json({ success: true, recorded: false });
  }

  await recordAcquisitionEvent({
    eventId: PER_BUSINESS_EVENTS.has(type) ? `${type}:${businessId}` : `${type}:${clientEventId}`,
    type: type as 'signup_started' | 'funnel_preview_opened' | 'checkout_started' | 'business_profile_created' | 'funnel_draft_created',
    visitorId,
    authUserId: userId,
    partnerId,
    touchId: eventTouchId,
    campaignId,
    businessId,
    properties: typeof body.path === 'string' ? { path: body.path.slice(0, 200) } : {},
  }, db);

  return NextResponse.json({ success: true, recorded: true });
}
