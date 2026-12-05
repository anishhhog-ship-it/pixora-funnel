/* eslint-disable @typescript-eslint/no-explicit-any -- service-role Supabase client; the generated types do not cover the owner-app tables */
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { extractAuthToken } from '@/services/salesAuthService';
import { businessIdsFor, ownerIdsFor } from '@/services/ownerProfile';
import { normalizeWhatsApp } from '@/services/marketingSource';
import { alertOwners, savePreviewLead } from '@/services/ownerAlerts';

export const dynamic = 'force-dynamic';

type Db = any;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail = (error: string, status: number) => NextResponse.json({ success: false, error }, { status });

async function ownedBusiness(req: NextRequest, db: Db, businessId: string) {
  const token = extractAuthToken(req);
  if (!token) return { user: null, business: null };
  const { data: { user } } = await db.auth.getUser(token).catch(() => ({ data: { user: null } }));
  if (!user || !UUID_RE.test(businessId)) return { user, business: null };
  const ids = await businessIdsFor(db, await ownerIdsFor(db, user.id));
  if (!ids.includes(businessId)) return { user, business: null };
  const { data: business } = await db.from('businesses').select('id, name, city, phone, plan_status').eq('id', businessId).maybeSingle();
  return { user, business };
}

/** GET /api/preview/whatsapp?businessId=  → whether we already have the owner's WhatsApp. */
export async function GET(req: NextRequest) {
  const db = getSupabaseAdminClient() as Db;
  const { user, business } = await ownedBusiness(req, db, req.nextUrl.searchParams.get('businessId') || '');
  if (!user) return fail('Sign in to continue.', 401);
  if (!business) return fail('Business not found.', 404);
  const { data: lead } = await db.from('recovery_leads').select('whatsapp').eq('business_id', business.id).maybeSingle();
  return NextResponse.json({
    success: true,
    saved: Boolean(lead?.whatsapp),
    suggestion: lead?.whatsapp ? null : normalizeWhatsApp(business.phone || '')?.replace(/^91(?=\d{10}$)/, '') || null,
  });
}

/**
 * POST /api/preview/whatsapp { businessId, whatsapp }
 * The preview owner asks for their go-live offer on WhatsApp. Saved for the
 * owner app's "Recover" list. Only the business's own owner can call this.
 */
export async function POST(req: NextRequest) {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return fail('Not allowed.', 403);
  const db = getSupabaseAdminClient() as Db;
  const body = await req.json().catch(() => ({}));
  const { user, business } = await ownedBusiness(req, db, typeof body.businessId === 'string' ? body.businessId : '');
  if (!user) return fail('Your session has ended. Please sign in again.', 401);
  if (!business) return fail('Business not found.', 404);

  const whatsapp = normalizeWhatsApp(body.whatsapp);
  if (!whatsapp) return fail('Enter a valid 10-digit WhatsApp number.', 400);

  const result = await savePreviewLead({ businessId: business.id, authUserId: user.id, name: business.name, whatsapp, source: 'preview' }, db);
  if (!result.saved) return fail('Could not save your number. Please try again.', 500);
  if (business.plan_status === 'draft') {
    await alertOwners({ title: 'Preview owner wants the offer', body: `${business.name}${business.city ? `, ${business.city}` : ''} shared their WhatsApp.`, screen: 'recover' }, db);
  }
  return NextResponse.json({ success: true });
}