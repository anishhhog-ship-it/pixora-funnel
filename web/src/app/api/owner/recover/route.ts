/* eslint-disable @typescript-eslint/no-explicit-any -- service-role Supabase client; the generated types do not cover the owner-app tables */
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/services/partnerProgram/adminGuard';
import { authIdsForOwners, ownerDb, sourcesFor } from '@/services/ownerData';
import { formatWhatsApp, normalizeWhatsApp, SOURCE_LABEL, type TrafficSource } from '@/services/marketingSource';

export const dynamic = 'force-dynamic';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://funnel.pixoraautomations.com';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STAGES = new Set(['new', 'contacted', 'replied', 'won', 'lost']);

interface Item {
  key: string;
  businessId: string | null;
  leadId: string | null;
  name: string;
  business: string | null;
  city: string | null;
  category: string | null;
  whatsapp: string | null;
  whatsappDisplay: string;
  email: string | null;
  stage: string;
  source: string;
  sourceLabel: string;
  hot: boolean;
  checkoutAmount: number | null;
  createdAt: string;
  lastContactedAt: string | null;
  contactCount: number;
  note: string | null;
  previewUrl: string | null;
  goLiveUrl: string;
}

/**
 * GET /api/owner/recover?tab=hot|new|contacted|won|all
 * Unpaid previews and chatbot visitors to win back on WhatsApp. "Hot" means
 * they started paying in the last 30 days but did not finish.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, { superAdminOnly: true });
  if (!auth.ok) return auth.response;
  try {
    const db = ownerDb();
    const since = new Date(Date.now() - 180 * 86_400_000).toISOString();
    const [draftsRes, leadsRes, ordersRes] = await Promise.all([
      db.from('businesses').select('id, name, city, category, owner_id, plan_status, created_at, slug, phone, email').eq('plan_status', 'draft').gte('created_at', since).order('created_at', { ascending: false }).limit(800),
      db.from('recovery_leads').select('*').order('created_at', { ascending: false }).limit(1500),
      db.from('sales_orders').select('business_id, amount_paise, created_at, payment_status').eq('gateway', 'cashfree').in('payment_status', ['PENDING', 'FAILED']).gte('created_at', new Date(Date.now() - 30 * 86_400_000).toISOString()).order('created_at', { ascending: false }).limit(800),
    ]);
    if (draftsRes.error) throw new Error(draftsRes.error.message);

    const leads = leadsRes.data || [];
    const leadByBiz = new Map<string, any>(leads.filter((l: any) => l.business_id).map((l: any) => [l.business_id, l]));
    const hotByBiz = new Map<string, { amount: number; at: string }>();
    for (const o of ordersRes.data || []) if (o.business_id && !hotByBiz.has(o.business_id)) hotByBiz.set(o.business_id, { amount: Number(o.amount_paise || 0) / 100, at: o.created_at });

    // Businesses to show: drafts + anyone who tried to pay + anyone with a lead row.
    const businesses = new Map<string, any>((draftsRes.data || []).map((b: any) => [b.id, b]));
    const extraIds = [...new Set([...hotByBiz.keys(), ...leadByBiz.keys()])].filter((id) => !businesses.has(id));
    for (let i = 0; i < extraIds.length; i += 200) {
      const { data } = await db.from('businesses').select('id, name, city, category, owner_id, plan_status, created_at, slug, phone, email').in('id', extraIds.slice(i, i + 200));
      for (const b of data || []) businesses.set(b.id, b);
    }
    const bizIds = [...businesses.keys()];
    const demoIds = new Set<string>();
    for (let i = 0; i < bizIds.length; i += 200) {
      const { data } = await db.from('sales_demos').select('business_id').in('business_id', bizIds.slice(i, i + 200));
      for (const d of data || []) demoIds.add(d.business_id);
    }

    const list = [...businesses.values()].filter((b) => !demoIds.has(b.id));
    const ownerMap = await authIdsForOwners(db, list.map((b) => b.owner_id));
    const profileIds = list.map((b) => b.owner_id).filter(Boolean);
    const profiles = new Map<string, any>();
    for (let i = 0; i < profileIds.length; i += 200) {
      const { data } = await db.from('profiles').select('id, full_name, email, phone').in('id', profileIds.slice(i, i + 200));
      for (const p of data || []) profiles.set(p.id, p);
    }
    const sources = await sourcesFor(db, [...ownerMap.values()]);

    const items: Item[] = list.map((b) => {
      const lead = leadByBiz.get(b.id);
      const profile = profiles.get(b.owner_id);
      const whatsapp = lead?.whatsapp || normalizeWhatsApp(b.phone || '') || normalizeWhatsApp(profile?.phone || '');
      const hot = hotByBiz.get(b.id);
      const source = sources.get(ownerMap.get(b.owner_id) || '') || 'direct';
      const stage = b.plan_status === 'active' ? 'won' : lead?.stage || 'new';
      const ownerName = (profile?.full_name || '').trim();
      return {
        key: `b:${b.id}`,
        businessId: b.id,
        leadId: lead?.id || null,
        name: ownerName && !ownerName.includes('@') ? ownerName : b.name,
        business: b.name,
        city: b.city,
        category: b.category,
        whatsapp,
        whatsappDisplay: formatWhatsApp(whatsapp),
        email: profile?.email || b.email || null,
        stage,
        source,
        sourceLabel: SOURCE_LABEL[source as TrafficSource] || 'Direct',
        hot: Boolean(hot) && b.plan_status !== 'active',
        checkoutAmount: hot?.amount ?? null,
        createdAt: b.created_at,
        lastContactedAt: lead?.last_contacted_at || null,
        contactCount: lead?.contact_count || 0,
        note: lead?.note || null,
        previewUrl: b.slug ? `${APP_URL}/f/${b.slug}` : null,
        goLiveUrl: `${APP_URL}/dashboard?golive=1`,
      };
    });

    // Chatbot visitors who left a WhatsApp number, and people who gave their
    // number at step 1 of the free preview but stopped before making it.
    for (const lead of leads.filter((l: any) => !l.business_id)) {
      const started = lead.source === 'onboarding';
      items.push({
        key: `l:${lead.id}`,
        businessId: null,
        leadId: lead.id,
        name: lead.name || (started ? 'Started a preview' : 'Website visitor'),
        business: null,
        city: null,
        category: null,
        whatsapp: lead.whatsapp,
        whatsappDisplay: formatWhatsApp(lead.whatsapp),
        email: null,
        stage: lead.stage,
        source: lead.source,
        sourceLabel: lead.source === 'chatbot' ? 'Chatbot' : started ? 'Stopped at step 2' : 'Website',
        hot: false,
        checkoutAmount: null,
        createdAt: lead.created_at,
        lastContactedAt: lead.last_contacted_at,
        contactCount: lead.contact_count || 0,
        note: lead.note,
        previewUrl: null,
        goLiveUrl: `${APP_URL}/onboarding`,
      });
    }

    items.sort((a, b) => Number(b.hot) - Number(a.hot) || Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const open = items.filter((i) => i.stage !== 'won' && i.stage !== 'lost');
    const counts = {
      all: open.length,
      hot: open.filter((i) => i.hot).length,
      new: open.filter((i) => i.stage === 'new').length,
      contacted: open.filter((i) => i.stage === 'contacted' || i.stage === 'replied').length,
      won: items.filter((i) => i.stage === 'won').length,
      withWhatsApp: open.filter((i) => i.whatsapp).length,
    };
    const tab = req.nextUrl.searchParams.get('tab') || 'all';
    const filtered =
      tab === 'hot' ? open.filter((i) => i.hot)
      : tab === 'new' ? open.filter((i) => i.stage === 'new')
      : tab === 'contacted' ? open.filter((i) => i.stage === 'contacted' || i.stage === 'replied')
      : tab === 'won' ? items.filter((i) => i.stage === 'won')
      : open;
    return NextResponse.json({ success: true, counts, items: filtered.slice(0, 300) });
  } catch (err) {
    console.error('owner recover list failed:', (err as Error)?.message);
    return NextResponse.json({ success: false, error: 'Could not load the list. Pull down to try again.' }, { status: 500 });
  }
}

/**
 * POST /api/owner/recover { businessId? | leadId?, action: 'sent'|'stage'|'note'|'whatsapp', stage?, template?, note?, whatsapp? }
 * Records that an offer was sent, moves the stage, or saves a note/number.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, { superAdminOnly: true });
  if (!auth.ok) return auth.response;
  const body = await req.json().catch(() => ({}));
  const db = ownerDb();
  const now = new Date().toISOString();

  let lead: any = null;
  if (typeof body.leadId === 'string' && UUID_RE.test(body.leadId)) {
    const { data } = await db.from('recovery_leads').select('*').eq('id', body.leadId).maybeSingle();
    lead = data;
  } else if (typeof body.businessId === 'string' && UUID_RE.test(body.businessId)) {
    const { data } = await db.from('recovery_leads').select('*').eq('business_id', body.businessId).maybeSingle();
    lead = data;
    if (!lead) {
      const { data: biz } = await db.from('businesses').select('id, name, phone').eq('id', body.businessId).maybeSingle();
      if (!biz) return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });
      const { data: created, error } = await db.from('recovery_leads').insert({ business_id: biz.id, name: biz.name, whatsapp: normalizeWhatsApp(biz.phone || ''), source: 'preview' }).select('*').single();
      if (error) return NextResponse.json({ success: false, error: 'Could not save' }, { status: 500 });
      lead = created;
    }
  }
  if (!lead) return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });

  const update: Record<string, unknown> = { updated_at: now };
  if (body.action === 'sent') {
    update.contact_count = (lead.contact_count || 0) + 1;
    update.last_contacted_at = now;
    update.last_template = typeof body.template === 'string' ? body.template.slice(0, 60) : null;
    if (lead.stage === 'new') update.stage = 'contacted';
  } else if (body.action === 'stage' && STAGES.has(body.stage)) {
    update.stage = body.stage;
  } else if (body.action === 'note') {
    update.note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) || null : null;
  } else if (body.action === 'whatsapp') {
    const whatsapp = normalizeWhatsApp(body.whatsapp);
    if (!whatsapp) return NextResponse.json({ success: false, error: 'Enter a valid WhatsApp number.' }, { status: 400 });
    update.whatsapp = whatsapp;
  } else {
    return NextResponse.json({ success: false, error: 'Unknown action' }, { status: 400 });
  }
  const { error } = await db.from('recovery_leads').update(update).eq('id', lead.id);
  if (error) return NextResponse.json({ success: false, error: 'Could not save' }, { status: 500 });
  return NextResponse.json({ success: true });
}