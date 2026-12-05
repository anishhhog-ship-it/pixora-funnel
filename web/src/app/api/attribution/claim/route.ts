import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { extractAuthToken } from '@/services/salesAuthService';
import { claimAttributionForUser } from '@/services/partnerProgram/attribution';
import { linkMarketingSource } from '@/services/marketingAttribution';

export const dynamic = 'force-dynamic';

/**
 * POST /api/attribution/claim — called by the browser right after signup or
 * login. Locks the customer's partner attribution once (idempotent). The
 * partner comes only from the signed cookies + server rules, never the body.
 * Response deliberately reveals nothing about which partner was attributed.
 */
export async function POST(req: NextRequest) {
  const token = extractAuthToken(req);
  if (!token) return NextResponse.json({ success: false }, { status: 401 });

  const db = getSupabaseAdminClient() as any;
  const { data: { user }, error } = await db.auth.getUser(token);
  if (error || !user) return NextResponse.json({ success: false }, { status: 401 });

  try {
    await claimAttributionForUser(req, user);
  } catch (err) {
    console.warn('attribution claim failed:', (err as Error)?.message);
  }
  await linkMarketingSource(req, user, db);
  return NextResponse.json({ success: true });
}
