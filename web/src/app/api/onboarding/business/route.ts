import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { extractAuthToken } from '@/services/salesAuthService';
import { claimAttributionForUser } from '@/services/partnerProgram/attribution';
import { linkMarketingSource } from '@/services/marketingAttribution';
import { alertOwners, savePreviewLead } from '@/services/ownerAlerts';
import { resolveBusinessType } from '@/config/businessCategories';
import { parseOnboardingBusiness, slugBase } from '@/services/onboardingInput';
import { businessIdsFor, ensureOwnerProfile, ownerIdsFor } from '@/services/ownerProfile';

export const dynamic = 'force-dynamic';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://funnel.pixoraautomations.com';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- service-role client; generated types do not cover every table used here
type Db = any;

const fail = (error: string, status: number, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ success: false, error, ...extra }, { status });

async function signedInUser(req: NextRequest, db: Db) {
  const token = extractAuthToken(req);
  if (!token) return null;
  const { data: { user }, error } = await db.auth.getUser(token);
  return error || !user ? null : user;
}

/** The first business this user already owns or belongs to, if any. */
async function existingBusiness(db: Db, authUserId: string) {
  const ids = await businessIdsFor(db, await ownerIdsFor(db, authUserId));
  if (!ids.length) return null;
  const { data, error } = await db.from('businesses').select('id,slug,name,plan_status').in('id', ids).order('created_at', { ascending: true }).limit(1);
  if (error) throw new Error(error.message);
  return data?.[0] || null;
}

/** A page address not used by any business or funnel yet. */
async function freeSlug(db: Db, name: string) {
  const base = slugBase(name);
  const taken = async (slug: string) => {
    const [biz, fun] = await Promise.all([
      db.from('businesses').select('id').eq('slug', slug).limit(1),
      db.from('funnels').select('id').eq('slug', slug).limit(1),
    ]);
    return Boolean(biz.data?.length || fun.data?.length);
  };
  if (!(await taken(base))) return base;
  for (let i = 2; i <= 30; i++) {
    const candidate = `${base}-${i}`;
    if (!(await taken(candidate))) return candidate;
  }
  return `${base}-${crypto.randomUUID().slice(0, 6)}`;
}

/**
 * GET /api/onboarding/business
 * The business this signed-in user already has, if any. Never creates anything.
 */
export async function GET(req: NextRequest) {
  const db = getSupabaseAdminClient() as Db;
  const user = await signedInUser(req, db);
  if (!user) return fail('Sign in to continue.', 401);
  try {
    const found = await existingBusiness(db, user.id);
    return NextResponse.json({ success: true, business: found ? { slug: found.slug, name: found.name, planStatus: found.plan_status } : null });
  } catch (error) {
    console.error('Onboarding status failed:', error instanceof Error ? error.message : 'unknown error');
    return fail('Could not check your account. Please try again.', 500);
  }
}

/**
 * POST /api/onboarding/business
 * Saves the owner's business as an unpublished free preview, with its review
 * page and QR. One business per account.
 */
export async function POST(req: NextRequest) {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return fail('Not allowed.', 403);
  const db = getSupabaseAdminClient() as Db;
  const user = await signedInUser(req, db);
  if (!user) return fail('Your session has ended. Please sign in again.', 401);

  const parsed = parseOnboardingBusiness(await req.json().catch(() => null));
  if (!parsed.ok) return fail(parsed.error, 400);
  const input = parsed.value;

  let businessId: string | null = null;
  try {
    const found = await existingBusiness(db, user.id);
    if (found) return fail('This account already has a review page.', 409, { business: { slug: found.slug, name: found.name } });

    await claimAttributionForUser(req, user).catch((err: unknown) => {
      console.warn('attribution claim failed:', (err as Error)?.message);
    });
    await linkMarketingSource(req, user, db);

    const profileId = await ensureOwnerProfile(db, user);
    // Any type is accepted; built-in types keep their own look, others borrow the closest one.
    const { label: categoryLabel, visual: category } = resolveBusinessType(input.category);
    const email = (user.email || '').toLowerCase().trim();
    const now = new Date().toISOString();

    let slug = await freeSlug(db, input.name);
    const row = {
      owner_id: profileId,
      name: input.name,
      category: categoryLabel,
      city: input.city,
      address: input.address || null,
      phone: input.phone || null,
      website: input.website || null,
      email: email || null,
      tagline: category.description,
      cover_image_url: category.backgroundImage,
      primary_color: category.defaultPrimaryColor,
      secondary_color: category.defaultSecondaryColor,
      visual_theme_id: category.id,
      menu_enabled: category.menuEnabled,
      services_enabled: category.servicesEnabled,
      products_enabled: category.productsEnabled,
      google_place_id: input.placeId || null,
      google_review_url: input.reviewUrl,
      google_maps_url: input.mapsUrl || null,
      status: 'draft',
      plan_status: 'draft',
      trial_expires_at: null,
      created_at: now,
      updated_at: now,
    };

    for (let attempt = 0; attempt < 2 && !businessId; attempt++) {
      const { data, error } = await db.from('businesses').insert({ ...row, slug }).select('id').single();
      if (!error) businessId = data.id;
      else if (error.code === '23505' && attempt === 0) slug = `${slugBase(input.name)}-${crypto.randomUUID().slice(0, 6)}`;
      else throw new Error(error.message);
    }
    if (!businessId) throw new Error('Business was not saved');

    const { data: funnel, error: funnelError } = await db.from('funnels').insert({
      business_id: businessId, slug, status: 'active', review_enabled: true, smart_review_enabled: true, created_at: now, updated_at: now,
    }).select('id').single();
    if (funnelError) throw new Error(funnelError.message);

    const { error: qrError } = await db.from('qr_codes').insert({
      business_id: businessId,
      funnel_id: funnel.id,
      name: `${input.name} QR`,
      short_code: `px-${crypto.randomUUID().slice(0, 8)}`,
      destination_url: `${APP_URL}/f/${slug}`,
      status: 'active',
      created_at: now,
      updated_at: now,
    });
    if (qrError) throw new Error(qrError.message);

    const extras = await Promise.all([
      db.from('business_members').upsert({ business_id: businessId, user_id: profileId, role: 'owner', updated_at: now }, { onConflict: 'business_id,user_id' }),
      db.from('business_settings').insert({ business_id: businessId, auto_reply_enabled: false, auto_reply_tone: 'Warm & Professional', auto_reply_language: 'English' }),
    ]);
    for (const { error } of extras) if (error) console.warn('Onboarding extra row warning:', error.message);

    // Owner app: the preview owner's WhatsApp (for the go-live offer) and a phone alert.
    await savePreviewLead({ businessId, authUserId: user.id, name: input.name, whatsapp: input.phone, source: 'onboarding' }, db);
    await alertOwners({ title: 'New free preview', body: `${input.name}${input.city ? `, ${input.city}` : ''} just made a preview.`, screen: 'recover' }, db);

    return NextResponse.json({ success: true, business: { id: businessId, slug, name: input.name } });
  } catch (error) {
    console.error('Onboarding save failed:', error instanceof Error ? error.message : 'unknown error');
    // Do not leave a half-made business behind; funnels and QR rows cascade.
    if (businessId) await db.from('businesses').delete().eq('id', businessId);
    return fail('Your page could not be saved. Please try again.', 500);
  }
}
