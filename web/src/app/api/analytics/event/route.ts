import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { privacyHash } from '@/services/partnerProgram/attributionCookie';
import { getPublicFunnelResolution } from '@/services/publicFunnelResolver';
import {
  browserName,
  deviceType,
  isAutomatedVisitor,
  parseFunnelEvent,
  SCAN_REPEAT_WINDOW_MS,
  VISITOR_EVENT_LIMIT,
} from '@/services/funnelEvents';

export const dynamic = 'force-dynamic';

const done = (recorded: boolean) => NextResponse.json({ success: true, recorded });

/**
 * POST /api/analytics/event  { type, slug, rating?, topic?, copied?, mode? }
 *
 * Saves a review-page event for a business dashboard. The business comes from
 * the page address on the server, never from the browser, and the visitor is
 * stored only as a salted hash.
 */
export async function POST(req: NextRequest) {
  const salt = process.env.ATTRIBUTION_COOKIE_SECRET;
  if (!salt) return done(false);
  if (req.headers.get('sec-fetch-site') === 'cross-site') return NextResponse.json({ success: false }, { status: 403 });

  const event = parseFunnelEvent(await req.json().catch(() => null));
  if (!event) return NextResponse.json({ success: false }, { status: 400 });

  const userAgent = req.headers.get('user-agent') || '';
  if (isAutomatedVisitor(userAgent)) return done(false);

  try {
    const { business, isLocked } = await getPublicFunnelResolution(event.slug);
    const businessId = business?.id || business?.businessId;
    // Previews and paused pages are not live, so their visits are not counted.
    if (!businessId || isLocked) return done(false);

    const ip = req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const visitor = privacyHash(salt, `${ip}|${userAgent}`) as string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- analytics tables are loosely typed in the generated types
    const db = getSupabaseAdminClient() as any;
    const since = (ms: number) => new Date(Date.now() - ms).toISOString();

    const recent = await db.from('analytics_events').select('id', { count: 'exact', head: true })
      .eq('business_id', businessId).eq('session_id', visitor).gte('created_at', since(VISITOR_EVENT_LIMIT.windowMs));
    if (recent.error || (recent.count ?? 0) >= VISITOR_EVENT_LIMIT.count) return done(false);

    if (event.type === 'funnel_loaded') {
      const seen = await db.from('analytics_events').select('id', { count: 'exact', head: true })
        .eq('business_id', businessId).eq('session_id', visitor).eq('event_type', 'funnel_loaded')
        .gte('created_at', since(SCAN_REPEAT_WINDOW_MS));
      if (seen.error || (seen.count ?? 0) > 0) return done(false);
      await db.from('qr_events').insert({
        business_id: businessId,
        session_id: visitor,
        event_type: 'scan',
        device_type: deviceType(userAgent),
        browser: browserName(userAgent),
        language: req.headers.get('accept-language')?.split(',')[0]?.trim().slice(0, 20) || null,
      });
    }

    const { error } = await db.from('analytics_events').insert({
      business_id: businessId,
      session_id: visitor,
      event_type: event.type,
      metadata: event.details,
    });
    if (error) throw new Error(error.message);
    return done(true);
  } catch (error) {
    console.error('Funnel event not saved:', error instanceof Error ? error.message : 'unknown error');
    return done(false);
  }
}
