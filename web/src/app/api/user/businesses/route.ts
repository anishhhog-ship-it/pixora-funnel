import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { extractAuthToken } from '@/services/salesAuthService';
import { Business } from '@/types';
import { resolveBusinessPlanStatus } from '@/services/businessAccess';
import { escapeLikePattern } from '@/services/clientAccountService';
import { claimAttributionForUser } from '@/services/partnerProgram/attribution';
import { ensureOwnerProfile, ownerIdsFor } from '@/services/ownerProfile';

/**
 * Authoritatively resolves and auto-links businesses belonging to the authenticated client.
 * Bypasses RLS using Supabase Admin client so that clients onboarded or credentialed
 * by sales reps NEVER hit a "No business profile attached to this email" dead end.
 */
async function resolveUserBusinesses(req: NextRequest) {
  try {
    const token = extractAuthToken(req);
    if (!token) {
      return NextResponse.json({ success: false, error: 'Authorization header required' }, { status: 401 });
    }

    const admin = getSupabaseAdminClient() as any;
    const { data: { user }, error: userErr } = await admin.auth.getUser(token);

    if (userErr || !user) {
      return NextResponse.json({ success: false, error: 'Invalid or expired user session' }, { status: 401 });
    }

    // Lock partner attribution on first authenticated visit (any login method).
    await claimAttributionForUser(req, user).catch((err: unknown) => {
      console.warn('attribution claim failed:', (err as Error)?.message);
    });

    const userId = user.id;
    const email = (user.email || '').toLowerCase().trim();
    const fullName = user.user_metadata?.full_name || 'Business Owner';
    // owner_id and business_members.user_id hold the profile id (older rows may hold the login id).
    const ownerIds = await ownerIdsFor(admin, userId);

    // 1. Direct owner_id query on businesses
    const { data: ownedList } = await admin
      .from('businesses')
      .select('*')
      .in('owner_id', ownerIds)
      .order('created_at', { ascending: false });

    const businesses: any[] = ownedList ? [...ownedList] : [];

    // 2. Query business_members memberships
    try {
      const { data: memberList } = await admin
        .from('business_members')
        .select('business_id')
        .in('user_id', ownerIds);

      const memberBizIds = (memberList || []).map((m: any) => m.business_id).filter(Boolean);
      if (memberBizIds.length > 0) {
        const { data: memberBizs } = await admin
          .from('businesses')
          .select('*')
          .in('id', memberBizIds);
        if (memberBizs) {
          for (const mb of memberBizs) {
            if (!businesses.some((b: any) => b.id === mb.id)) {
              businesses.push(mb);
            }
          }
        }
      }
    } catch (e) {
      console.warn('business_members lookup warning:', e);
    }

    // 3-5. Link businesses prepared for this customer by email (sales handover).
    // SECURITY: only when Supabase has CONFIRMED the user's email, only on an
    // exact (wildcard-escaped) match, and only for businesses that have NO
    // owner yet. A business that already has an owner is never reassigned.
    const emailConfirmed = Boolean(email && user.email_confirmed_at);
    const emailPattern = escapeLikePattern(email);

    let profileId: string | null = null;
    const claimUnownedBusiness = async (bizId: string) => {
      profileId = profileId || await ensureOwnerProfile(admin, user);
      const { data: claimed } = await admin
        .from('businesses')
        .update({ owner_id: profileId, updated_at: new Date().toISOString() })
        .eq('id', bizId)
        .is('owner_id', null)
        .select('*')
        .maybeSingle();
      if (!claimed) return;
      if (!businesses.some((b: any) => b.id === claimed.id)) businesses.push(claimed);
      const { error: memberErr } = await admin.from('business_members').upsert({
        business_id: claimed.id,
        user_id: profileId,
        role: 'owner',
        updated_at: new Date().toISOString(),
      }, { onConflict: 'business_id,user_id' });
      if (memberErr) console.warn('business_members link warning:', memberErr.message);
    };

    if (emailConfirmed) {
      try {
        const { data: emailBizs } = await admin
          .from('businesses')
          .select('id')
          .is('owner_id', null)
          .ilike('email', emailPattern);
        for (const eb of emailBizs || []) await claimUnownedBusiness(eb.id);
      } catch (e) {
        console.warn('email businesses lookup warning:', e);
      }
    }

    if (businesses.length === 0 && emailConfirmed) {
      try {
        const [byCustomer, bySnapshot] = await Promise.all([
          admin.from('sales_orders').select('id, business_id').eq('customer_id', userId),
          admin.from('sales_orders').select('id, business_id').ilike('plan_snapshot->>customerEmail', emailPattern),
        ]);
        const orders = [...(byCustomer.data || []), ...(bySnapshot.data || [])];
        for (const ord of orders) {
          if (!ord.business_id) continue;
          await claimUnownedBusiness(ord.business_id);
          if (businesses.some((b: any) => b.id === ord.business_id)) {
            await admin.from('sales_orders').update({ customer_id: userId }).eq('id', ord.id).is('customer_id', null);
          }
        }
      } catch (e) {
        console.warn('sales_orders lookup warning:', e);
      }
    }

    if (businesses.length === 0 && emailConfirmed) {
      try {
        const { data: prospectRows } = await admin
          .from('prospects')
          .select('converted_business_id')
          .ilike('email', emailPattern)
          .not('converted_business_id', 'is', null);
        for (const p of prospectRows || []) await claimUnownedBusiness(p.converted_business_id);
      } catch (e) {
        console.warn('prospects lookup warning:', e);
      }
    }

    // New owners create their business in onboarding (/onboarding), so
    // nothing is created here.

    // 8. Map to client Business type
    const mappedBusinesses: Business[] = businesses.map((b: any) => ({
      businessId: b.id,
      id: b.id,
      ownerId: b.owner_id || userId,
      userId: b.owner_id || userId,
      slug: b.slug,
      name: b.name,
      category: b.category || 'Local Business',
      city: b.city || 'Jaipur',
      address: b.address || '',
      website: b.website || '',
      description: b.description || '',
      logo: b.logo_url || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400&h=400&fit=crop',
      coverImage: b.cover_image_url || 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&h=400&fit=crop',
      googlePlaceId: b.google_place_id || '',
      googleReviewUrl: b.google_review_url || undefined,
      googleMapsUrl: b.google_maps_url || undefined,
      ownerName: fullName,
      phone: b.phone || '',
      email: b.email || email,
      planStatus: resolveBusinessPlanStatus(b),
      trialExpiresAt: b.trial_expires_at || undefined,
      qrScans: b.qr_scans || 0,
      reviewsCount: b.reviews_count || 0,
      createdAt: b.created_at,
      theme: {
        primaryColor: b.primary_color || '#0B3D2E',
        secondaryColor: b.secondary_color || '#D4AF37',
        accentColor: b.accent_color || '#FDFBF7',
        logo: b.logo_url || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400&h=400&fit=crop',
        coverImage: b.cover_image_url || 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&h=400&fit=crop',
        businessName: b.name,
        category: b.category || 'Local Business',
        tagline: b.tagline || '',
        menuEnabled: b.menu_enabled ?? true,
      },
    }));

    return NextResponse.json({
      success: true,
      businesses: mappedBusinesses,
      activeSlug: mappedBusinesses[0]?.slug || '',
    });
  } catch (err: any) {
    console.error('Error resolving user businesses:', err);
    return NextResponse.json({ success: false, error: err?.message || 'Server error' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return resolveUserBusinesses(req);
}

export async function POST(req: NextRequest) {
  return resolveUserBusinesses(req);
}
