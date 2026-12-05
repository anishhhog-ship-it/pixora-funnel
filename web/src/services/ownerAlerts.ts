/* eslint-disable @typescript-eslint/no-explicit-any -- service-role Supabase client; the generated types do not cover the owner-app tables */
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { normalizeWhatsApp } from '@/services/marketingSource';

/**
 * Phone alerts for the owner app ("New sale ₹2,599", "New free preview").
 * Sent free through Expo's push service to phones that signed in to the
 * Pixora Admin app (push_tokens.app = 'admin'). Never throws.
 */

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
type Db = any;

export async function alertOwners(
  message: { title: string; body: string; screen?: string },
  db: Db = getSupabaseAdminClient(),
): Promise<void> {
  try {
    const { data: rows } = await db.from('push_tokens').select('token').eq('app', 'admin').limit(20);
    const tokens = (rows || []).map((r: { token: string }) => r.token).filter(Boolean);
    if (!tokens.length) return;
    const headers: Record<string, string> = { Accept: 'application/json', 'Content-Type': 'application/json' };
    if (process.env.EXPO_ACCESS_TOKEN) headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
    const res = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify(tokens.map((to: string) => ({
        to,
        title: message.title.slice(0, 80),
        body: message.body.slice(0, 200),
        sound: 'default',
        channelId: 'owner',
        data: message.screen ? { screen: message.screen } : {},
      }))),
      signal: AbortSignal.timeout(8000),
    });
    const json = await res.json().catch(() => null);
    const dead: string[] = [];
    (json?.data || []).forEach((ticket: { status?: string; details?: { error?: string } }, i: number) => {
      if (ticket?.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') dead.push(tokens[i]);
    });
    if (dead.length) await db.from('push_tokens').delete().in('token', dead);
  } catch (err) {
    console.warn('owner alert not sent:', (err as Error)?.message);
  }
}

/**
 * Saves (or updates) the WhatsApp number of a preview owner so the owner app
 * can send them a go-live offer. One row per business. Never throws.
 */
export async function savePreviewLead(
  input: { businessId: string; authUserId: string | null; name: string | null; whatsapp: unknown; source: 'preview' | 'onboarding' | 'checkout' },
  db: Db = getSupabaseAdminClient(),
): Promise<{ saved: boolean; whatsapp: string | null }> {
  const whatsapp = normalizeWhatsApp(input.whatsapp);
  try {
    const now = new Date().toISOString();
    const { data: existing } = await db.from('recovery_leads').select('id, whatsapp').eq('business_id', input.businessId).maybeSingle();
    if (existing) {
      if (whatsapp && whatsapp !== existing.whatsapp) {
        await db.from('recovery_leads').update({ whatsapp, updated_at: now }).eq('id', existing.id);
      }
      return { saved: true, whatsapp: whatsapp || existing.whatsapp };
    }
    // The number they gave at step 1 of the free preview: link it to the new business.
    if (input.authUserId) {
      const { data: started } = await db.from('recovery_leads').select('id, whatsapp').eq('auth_user_id', input.authUserId).is('business_id', null).limit(1);
      if (started?.[0]) {
        const keep = whatsapp || started[0].whatsapp;
        await db.from('recovery_leads').update({ business_id: input.businessId, name: input.name, whatsapp: keep, source: input.source, note: null, updated_at: now }).eq('id', started[0].id);
        return { saved: true, whatsapp: keep };
      }
    }
    const { error } = await db.from('recovery_leads').insert({
      business_id: input.businessId,
      auth_user_id: input.authUserId,
      name: input.name,
      whatsapp,
      source: input.source,
      created_at: now,
      updated_at: now,
    });
    if (error && error.code !== '23505') throw new Error(error.message);
    return { saved: true, whatsapp };
  } catch (err) {
    console.warn('preview lead not saved:', (err as Error)?.message);
    return { saved: false, whatsapp };
  }
}