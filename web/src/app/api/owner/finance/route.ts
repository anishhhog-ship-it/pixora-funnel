/* eslint-disable @typescript-eslint/no-explicit-any -- service-role Supabase client; the generated types do not cover the owner-app tables */
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/services/partnerProgram/adminGuard';
import { loadFinanceSettings, ownerDb } from '@/services/ownerData';
import { istDay, parseSettingsInput } from '@/services/ownerFinance';
import { metaStatus, syncMetaSpend } from '@/services/metaAds';

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const CATEGORIES = new Set(['ads_other', 'hosting', 'nfc_stock', 'printing', 'salary', 'tools', 'travel', 'other']);

/** GET /api/owner/finance → cost settings, recent expenses, manual ad spend, Meta status. */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, { superAdminOnly: true });
  if (!auth.ok) return auth.response;
  const db = ownerDb();
  const since = istDay(new Date(Date.now() - 90 * 86_400_000));
  const [settings, expenses, manual, lastSync] = await Promise.all([
    loadFinanceSettings(db),
    db.from('owner_expenses').select('id, spent_on, category, amount_inr, note').gte('spent_on', since).order('spent_on', { ascending: false }).limit(200),
    db.from('ad_spend_daily').select('day, spend_inr, note').eq('source', 'manual').gte('day', since).order('day', { ascending: false }).limit(120),
    db.from('ad_spend_daily').select('synced_at').eq('source', 'meta').order('synced_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  return NextResponse.json({
    success: true,
    settings,
    expenses: (expenses.data || []).map((e: any) => ({ id: e.id, day: e.spent_on, category: e.category, amount: Number(e.amount_inr), note: e.note })),
    manualAdSpend: (manual.data || []).map((m: any) => ({ day: m.day, amount: Number(m.spend_inr), note: m.note })),
    meta: { ...(await metaStatus(db)), lastSync: lastSync.data?.synced_at || null },
  });
}

/**
 * POST /api/owner/finance { action, ... }
 *   saveSettings { gatewayFeePercent, pricesIncludeGst, ... }
 *   addExpense   { day, category, amount, note }
 *   deleteExpense{ id }
 *   setAdSpend   { day, amount, note }   (manual ad spend; 0 removes the day)
 *   syncMeta     {}                      (pull spend from Meta now)
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, { superAdminOnly: true });
  if (!auth.ok) return auth.response;
  const db = ownerDb();
  const body = await req.json().catch(() => ({}));
  const bad = (error: string) => NextResponse.json({ success: false, error }, { status: 400 });

  try {
    switch (body.action) {
      case 'saveSettings': {
        const parsed = parseSettingsInput(body);
        if (!parsed.ok) return bad(parsed.error);
        const { error } = await db.from('owner_finance_settings').upsert({ id: 1, ...parsed.row, updated_at: new Date().toISOString() });
        if (error) throw new Error(error.message);
        return NextResponse.json({ success: true, settings: await loadFinanceSettings(db) });
      }
      case 'addExpense': {
        const amount = Number(body.amount);
        const day = typeof body.day === 'string' && DAY_RE.test(body.day) ? body.day : istDay(new Date());
        if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) return bad('Enter an amount above ₹0.');
        const category = CATEGORIES.has(body.category) ? body.category : 'other';
        const note = typeof body.note === 'string' ? body.note.trim().slice(0, 200) || null : null;
        const { error } = await db.from('owner_expenses').insert({ spent_on: day, category, amount_inr: Math.round(amount * 100) / 100, note, created_by: auth.admin.authUserId });
        if (error) throw new Error(error.message);
        return NextResponse.json({ success: true });
      }
      case 'deleteExpense': {
        if (typeof body.id !== 'string' || !UUID_RE.test(body.id)) return bad('Not found.');
        const { error } = await db.from('owner_expenses').delete().eq('id', body.id);
        if (error) throw new Error(error.message);
        return NextResponse.json({ success: true });
      }
      case 'setAdSpend': {
        const amount = Number(body.amount);
        if (typeof body.day !== 'string' || !DAY_RE.test(body.day)) return bad('Pick a day.');
        if (!Number.isFinite(amount) || amount < 0 || amount > 10_000_000) return bad('Enter the amount spent.');
        if (amount === 0) {
          await db.from('ad_spend_daily').delete().eq('day', body.day).eq('source', 'manual');
        } else {
          const note = typeof body.note === 'string' ? body.note.trim().slice(0, 200) || null : null;
          const { error } = await db.from('ad_spend_daily').upsert({ day: body.day, source: 'manual', spend_inr: Math.round(amount * 100) / 100, note, synced_at: new Date().toISOString() }, { onConflict: 'day,source' });
          if (error) throw new Error(error.message);
        }
        return NextResponse.json({ success: true });
      }
      case 'syncMeta': {
        const result = await syncMetaSpend(90, db);
        return NextResponse.json({ success: true, ...result });
      }
      default:
        return bad('Unknown action.');
    }
  } catch (err) {
    const message = (err as Error)?.message || 'Could not save.';
    console.error('owner finance failed:', message);
    return NextResponse.json({ success: false, error: /Meta|token|connected/i.test(message) ? message : 'Could not save. Please try again.' }, { status: 500 });
  }
}