import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { extractAuthToken } from '@/services/salesAuthService';
import { normalizeWhatsApp } from '@/services/marketingSource';

export const dynamic = 'force-dynamic';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- service-role client; generated types do not cover the owner-app tables
type Db = any;

const fail = (error: string, status: number) => NextResponse.json({ success: false, error }, { status });

/**
 * POST /api/onboarding/lead { whatsapp }
 * Step 1 of the free preview: keeps the WhatsApp number of someone who just
 * started (signed in without a login, or with one). If they stop before their
 * page is made, the owner app can still follow up. One row per person; it is
 * linked to their business when the preview is created.
 */
export async function POST(req: NextRequest) {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return fail('Not allowed.', 403);
  const token = extractAuthToken(req);
  if (!token) return fail('Your session has ended. Please start again.', 401);

  const db = getSupabaseAdminClient() as Db;
  const { data: { user }, error: userError } = await db.auth.getUser(token);
  if (userError || !user) return fail('Your session has ended. Please start again.', 401);

  const body = await req.json().catch(() => null);
  const whatsapp = normalizeWhatsApp(body?.whatsapp);
  if (!whatsapp) return fail('Enter a valid 10-digit WhatsApp number.', 400);

  try {
    const now = new Date().toISOString();
    const { data: existing } = await db.from('recovery_leads').select('id, whatsapp').eq('auth_user_id', user.id).order('created_at', { ascending: true }).limit(1);
    const row = existing?.[0];
    if (row) {
      if (row.whatsapp !== whatsapp) await db.from('recovery_leads').update({ whatsapp, updated_at: now }).eq('id', row.id);
    } else {
      const { error } = await db.from('recovery_leads').insert({
        auth_user_id: user.id,
        whatsapp,
        source: 'onboarding',
        note: 'Started a free preview',
        created_at: now,
        updated_at: now,
      });
      if (error) throw new Error(error.message);
    }
    // Keep the number on the profile too (dashboard, payments, owner app).
    await db.from('profiles').update({ phone: whatsapp, updated_at: now }).eq('auth_user_id', user.id).is('phone', null);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.warn('onboarding lead not saved:', error instanceof Error ? error.message : 'unknown error');
    // Never block the person from making their preview.
    return NextResponse.json({ success: true, saved: false });
  }
}
