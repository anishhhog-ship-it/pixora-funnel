import { NextRequest, NextResponse } from 'next/server';
import { getReviewTopics, normalizeBusinessCategory } from '@/config/businessCategories';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { privacyHash } from '@/services/partnerProgram/attributionCookie';
import { getPublicFunnelResolution } from '@/services/publicFunnelResolver';
import { parseDraftInput, requestReviewDraft, reserveDraft, type DraftUsageStore } from '@/services/reviewDraft';

export const dynamic = 'force-dynamic';

const SOURCE = 'ai_review_draft';

/** The funnel shows its own pre-written review whenever no draft comes back. */
const unavailable = (status: number) => NextResponse.json({ success: false }, { status });

function usageStore(): DraftUsageStore {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- system_logs is not in the generated DB types
  const db = getSupabaseAdminClient() as any;
  return {
    async record(visitor, businessId) {
      const { error } = await db.from('system_logs').insert({
        level: 'info', source: SOURCE, message: 'AI review draft requested', context: { visitor, businessId },
      });
      if (error) throw new Error(error.message);
    },
    async count({ visitor, businessId, sinceMs }) {
      let query = db.from('system_logs').select('id', { count: 'exact', head: true })
        .eq('source', SOURCE).gte('created_at', new Date(Date.now() - sinceMs).toISOString());
      if (visitor) query = query.eq('context->>visitor', visitor);
      if (businessId) query = query.eq('context->>businessId', businessId);
      const { count, error } = await query;
      if (error || count === null) throw new Error(error?.message || 'Could not count drafts');
      return count;
    },
  };
}

/** POST — draft a review from this customer's stars, topic and notes. */
export async function POST(req: NextRequest) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const salt = process.env.ATTRIBUTION_COOKIE_SECRET;
  if (!apiKey || !salt) return unavailable(503);
  if (req.headers.get('sec-fetch-site') === 'cross-site') return unavailable(403);

  const input = parseDraftInput(await req.json().catch(() => null));
  // Without stars the tone would be a guess, so the pre-written review stays.
  if (!input?.rating) return unavailable(400);

  try {
    // Name, category and topics come from our records, never from the browser.
    const { business, isLocked } = await getPublicFunnelResolution(input.slug);
    const businessId = business?.id || business?.businessId;
    if (!business || !businessId) return unavailable(404);
    if (isLocked) return unavailable(403);
    const topic = getReviewTopics(business.category).find((t) => t.toLowerCase() === input.topic.toLowerCase()) ?? '';
    if (!topic && !input.notes) return unavailable(400);

    const ip = req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    // Many phones share one mobile-network address, so the browser is included.
    const visitor = privacyHash(salt, `${ip}|${req.headers.get('user-agent') || ''}`) as string;
    if (!(await reserveDraft(usageStore(), visitor, businessId))) return unavailable(429);

    const review = await requestReviewDraft(
      { businessName: business.name, category: normalizeBusinessCategory(business.category).name, rating: input.rating, topic, notes: input.notes },
      { apiKey, model: process.env.OPENROUTER_MODEL?.trim() || undefined },
    );
    return NextResponse.json({ success: true, review });
  } catch (error) {
    console.error('AI review draft failed:', error instanceof Error ? error.message : 'unknown error');
    return unavailable(502);
  }
}
