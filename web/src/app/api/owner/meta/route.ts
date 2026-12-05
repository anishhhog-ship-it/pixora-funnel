/* eslint-disable @typescript-eslint/no-explicit-any -- service-role Supabase client; the generated types do not cover the owner-app tables */
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/services/partnerProgram/adminGuard';
import { ownerDb } from '@/services/ownerData';
import { syncMetaSpend } from '@/services/metaAds';
import { META_URL_PARAMETERS } from '@/services/marketingSource';
import {
  encryptSecret,
  inspectToken,
  listPixels,
  loadMetaConfig,
  looksLikeToken,
  saveIntegration,
  tokenHint,
} from '@/services/metaConnection';

export const dynamic = 'force-dynamic';

const bad = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status });

async function statusBody(db: any) {
  const c = await loadMetaConfig(db);
  const { data: last } = await db.from('ad_spend_daily').select('synced_at').eq('source', 'meta').order('synced_at', { ascending: false }).limit(1).maybeSingle();
  return {
    connected: Boolean(c.token && c.adAccountId),
    tokenSaved: Boolean(c.token),
    source: c.source,
    userName: c.userName,
    tokenHint: c.tokenHint,
    adAccount: c.adAccountId ? { id: c.adAccountId, name: c.adAccountName, currency: c.currency } : null,
    pixel: c.pixelId ? { id: c.pixelId, name: c.pixelName } : null,
    conversionsApi: Boolean(c.pixelId && c.capiToken),
    connectedAt: c.connectedAt,
    lastSync: last?.synced_at || null,
    urlParameters: META_URL_PARAMETERS,
  };
}

/**
 * GET /api/owner/meta            → connection status (never the token itself)
 * GET /api/owner/meta?options=1  → also the ad accounts and Pixels the saved token can see
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, { superAdminOnly: true });
  if (!auth.ok) return auth.response;
  const db = ownerDb();
  try {
    const body: Record<string, unknown> = { success: true, ...(await statusBody(db)) };
    if (req.nextUrl.searchParams.get('options') === '1') {
      const c = await loadMetaConfig(db);
      if (c.token) {
        try {
          const info = await inspectToken(c.token);
          body.accounts = info.accounts;
          const accountId = req.nextUrl.searchParams.get('account') || c.adAccountId || (info.accounts.length === 1 ? info.accounts[0].id : '');
          body.pixels = accountId && info.accounts.some((a) => a.id === accountId) ? await listPixels(c.token, accountId).catch(() => []) : [];
        } catch (err) {
          body.optionsError = (err as Error).message;
        }
      }
    }
    return NextResponse.json(body);
  } catch (err) {
    console.error('owner meta status failed:', (err as Error)?.message);
    return bad('Could not load the Meta connection.', 500);
  }
}

/**
 * POST /api/owner/meta { action, ... }
 *   connect    { token }                     check the token, save it encrypted, list its ad accounts
 *   select     { adAccountId, pixelId? }      choose the ad account (and Pixel), then pull 90 days of spend
 *   capi       { token | null }               save or remove the Conversions API token
 *   disconnect {}                             forget the saved Meta connection
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, { superAdminOnly: true });
  if (!auth.ok) return auth.response;
  const db = ownerDb();
  const body = await req.json().catch(() => ({}));

  try {
    switch (body.action) {
      case 'connect': {
        const token = typeof body.token === 'string' ? body.token.trim() : '';
        if (!looksLikeToken(token)) return bad('Paste the whole access token from Meta. It usually starts with EAA.');
        const info = await inspectToken(token);
        if (!info.accounts.length) return bad('This token cannot see any ad account. In Business settings, assign your ad account to the system user, then make a new token.');
        const only = info.accounts.length === 1 ? info.accounts[0] : null;
        const pixels = only ? await listPixels(token, only.id).catch(() => []) : [];
        const onlyPixel = pixels.length === 1 ? pixels[0] : null;
        await saveIntegration({
          meta_token_cipher: encryptSecret(token),
          meta_token_hint: tokenHint(token),
          meta_user_name: info.userName,
          meta_ad_account_id: only?.id || null,
          meta_ad_account_name: only?.name || null,
          meta_currency: only?.currency || null,
          meta_pixel_id: onlyPixel?.id || null,
          meta_pixel_name: onlyPixel?.name || null,
          meta_connected_at: new Date().toISOString(),
        }, db);
        let synced: number | null = null;
        if (only) synced = await syncMetaSpend(90, db).then((r) => r.days).catch(() => null);
        return NextResponse.json({ success: true, accounts: info.accounts, pixels, synced, ...(await statusBody(db)) });
      }

      case 'select': {
        const c = await loadMetaConfig(db);
        if (c.source === 'env') return bad('Meta is set in your hosting settings, so it cannot be changed here.');
        if (!c.token) return bad('Connect your Meta token first.');
        const info = await inspectToken(c.token);
        const account = info.accounts.find((a) => a.id === String(body.adAccountId || '').replace(/^act_/, ''));
        if (!account) return bad('Pick one of your ad accounts.');
        const pixels = await listPixels(c.token, account.id).catch(() => []);
        let pixel = pixels.find((p) => p.id === String(body.pixelId || '')) || null;
        if (!pixel && !body.pixelId && pixels.length === 1) pixel = pixels[0];
        if (body.pixelId && !pixel) return bad('That Pixel is not in this ad account.');
        const changedAccount = account.id !== c.adAccountId;
        await saveIntegration({
          meta_ad_account_id: account.id,
          meta_ad_account_name: account.name,
          meta_currency: account.currency,
          meta_pixel_id: pixel?.id || null,
          meta_pixel_name: pixel?.name || null,
        }, db);
        if (changedAccount) await db.from('ad_spend_daily').delete().eq('source', 'meta');
        let syncError: string | null = null;
        const synced = await syncMetaSpend(90, db).then((r) => r.days).catch((e: Error) => { syncError = e.message; return null; });
        return NextResponse.json({ success: true, pixels, synced, syncError, ...(await statusBody(db)) });
      }

      case 'capi': {
        if (body.token === null || body.token === '') {
          await saveIntegration({ meta_capi_token_cipher: null }, db);
        } else {
          const token = typeof body.token === 'string' ? body.token.trim() : '';
          if (!looksLikeToken(token)) return bad('Paste the whole Conversions API token from Events Manager.');
          await saveIntegration({ meta_capi_token_cipher: encryptSecret(token) }, db);
        }
        return NextResponse.json({ success: true, ...(await statusBody(db)) });
      }

      case 'disconnect': {
        await saveIntegration({
          meta_token_cipher: null, meta_token_hint: null, meta_user_name: null, meta_ad_account_id: null,
          meta_ad_account_name: null, meta_currency: null, meta_pixel_id: null, meta_pixel_name: null,
          meta_capi_token_cipher: null, meta_connected_at: null,
        }, db);
        return NextResponse.json({ success: true, ...(await statusBody(db)) });
      }

      default:
        return bad('Unknown action.');
    }
  } catch (err) {
    const message = (err as Error)?.message || 'Could not save.';
    console.error('owner meta failed:', message);
    return bad(/Meta|token|ad account|Pixel|system user/i.test(message) ? message : 'Could not reach Meta. Please try again.', 502);
  }
}
