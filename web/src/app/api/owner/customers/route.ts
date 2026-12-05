/* eslint-disable @typescript-eslint/no-explicit-any -- service-role Supabase client; the generated types do not cover the owner-app tables */
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/services/partnerProgram/adminGuard';
import { authIdsForOwners, ownerDb, sourcesFor } from '@/services/ownerData';
import { formatWhatsApp, normalizeWhatsApp, SOURCE_LABEL, type TrafficSource } from '@/services/marketingSource';

export const dynamic = 'force-dynamic';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://funnel.pixoraautomations.com';

/**
 * GET /api/owner/customers?filter=all|live|preview&search=
 * Businesses with their plan, owner contact and where they came from.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, { superAdminOnly: true });
  if (!auth.ok) return auth.response;
  try {
    const db = ownerDb();
    const filter = req.nextUrl.searchParams.get('filter') || 'all';
    const search = (req.nextUrl.searchParams.get('search') || '').trim().slice(0, 60);
    let query = db.from('businesses').select('id, name, city, category, owner_id, plan_status, status, created_at, slug, phone, email').order('created_at', { ascending: false }).limit(300);
    if (filter === 'live') query = query.eq('plan_status', 'active');
    if (filter === 'preview') query = query.eq('plan_status', 'draft');
    if (search) {
      const safe = search.replace(/[%,()*]/g, ' ');
      query = query.or(`name.ilike.%${safe}%,city.ilike.%${safe}%,category.ilike.%${safe}%,phone.ilike.%${safe}%`);
    }
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    const rows = data || [];

    const ids = rows.map((b: any) => b.id);
    const [ownerMap, paid, profilesRes, totals] = await Promise.all([
      authIdsForOwners(db, rows.map((b: any) => b.owner_id)),
      ids.length ? db.from('sales_orders').select('business_id, amount_inr, amount_paise, verified_at, is_test').in('business_id', ids).eq('payment_status', 'VERIFIED') : Promise.resolve({ data: [] }),
      rows.length ? db.from('profiles').select('id, full_name, email, phone').in('id', rows.map((b: any) => b.owner_id).filter(Boolean)) : Promise.resolve({ data: [] }),
      Promise.all([
        db.from('businesses').select('id', { count: 'exact', head: true }),
        db.from('businesses').select('id', { count: 'exact', head: true }).eq('plan_status', 'active'),
        db.from('businesses').select('id', { count: 'exact', head: true }).eq('plan_status', 'draft'),
      ]),
    ]);
    const sources = await sourcesFor(db, [...ownerMap.values()]);
    const profiles = new Map<string, any>((profilesRes.data || []).map((p: any) => [p.id, p]));
    const paidBy = new Map<string, { total: number; at: string | null }>();
    for (const o of paid.data || []) {
      if (o.is_test) continue;
      const v = paidBy.get(o.business_id) || { total: 0, at: null };
      v.total += Number(o.amount_inr ?? Number(o.amount_paise || 0) / 100);
      v.at = v.at && v.at > (o.verified_at || '') ? v.at : o.verified_at;
      paidBy.set(o.business_id, v);
    }

    return NextResponse.json({
      success: true,
      counts: { all: totals[0].count || 0, live: totals[1].count || 0, preview: totals[2].count || 0 },
      customers: rows.map((b: any) => {
        const profile = profiles.get(b.owner_id);
        const source = sources.get(ownerMap.get(b.owner_id) || '') || 'direct';
        const whatsapp = normalizeWhatsApp(b.phone || '') || normalizeWhatsApp(profile?.phone || '');
        const plan = b.plan_status === 'active' ? 'Live' : b.plan_status === 'draft' ? 'Preview' : b.plan_status === 'trial' ? 'Trial' : 'Ended';
        return {
          id: b.id,
          name: b.name,
          city: b.city,
          category: b.category,
          plan,
          owner: profile?.full_name && !String(profile.full_name).includes('@') ? profile.full_name : null,
          email: profile?.email || b.email || null,
          whatsapp,
          whatsappDisplay: formatWhatsApp(whatsapp),
          source,
          sourceLabel: SOURCE_LABEL[source as TrafficSource] || 'Direct',
          paid: Math.round(paidBy.get(b.id)?.total || 0),
          paidAt: paidBy.get(b.id)?.at || null,
          createdAt: b.created_at,
          pageUrl: b.slug ? `${APP_URL}/f/${b.slug}` : null,
        };
      }),
    });
  } catch (err) {
    console.error('owner customers failed:', (err as Error)?.message);
    return NextResponse.json({ success: false, error: 'Could not load customers. Pull down to try again.' }, { status: 500 });
  }
}