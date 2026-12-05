/* eslint-disable @typescript-eslint/no-explicit-any -- service-role Supabase client; the generated types do not cover the owner-app tables */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import { getSupabaseAdminClient } from '@/lib/supabase/server';

/**
 * Where the Meta settings come from.
 *
 * 1. Hosting env vars (META_ACCESS_TOKEN, META_AD_ACCOUNT_ID,
 *    NEXT_PUBLIC_META_PIXEL_ID, META_CAPI_TOKEN) win when they are set.
 * 2. Otherwise the connection the owner saved in the Pixora Admin app
 *    (table owner_integrations, tokens AES-256-GCM encrypted).
 *
 * Tokens never leave the server: the app only ever sees the last 4 characters.
 */

type Db = any;

export const GRAPH_VERSION = (process.env.META_GRAPH_VERSION || 'v23.0').trim();
const ID_RE = /^\d{5,25}$/;
const TOKEN_RE = /^[A-Za-z0-9_\-.|]{20,1200}$/;

export interface MetaConfig {
  token: string;
  adAccountId: string;
  pixelId: string;
  capiToken: string;
  source: 'env' | 'app' | null;
  userName: string | null;
  adAccountName: string | null;
  currency: string | null;
  pixelName: string | null;
  tokenHint: string | null;
  connectedAt: string | null;
}

const cleanId = (v: string | null | undefined) => {
  const raw = (v || '').trim().replace(/^act_/, '');
  return ID_RE.test(raw) ? raw : '';
};

// ---- encryption -----------------------------------------------------------

function key(): Buffer | null {
  const secret = (process.env.OWNER_SECRETS_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!secret) return null;
  return createHash('sha256').update(`pixora-owner-integrations:${secret}`).digest();
}

export function encryptSecret(plain: string): string {
  const k = key();
  if (!k) throw new Error('The server is missing its secret key.');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', k, iv);
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), body.toString('base64')].join('.');
}

export function decryptSecret(sealed: string | null | undefined): string {
  if (!sealed) return '';
  try {
    const [v, iv, tag, body] = sealed.split('.');
    const k = key();
    if (v !== 'v1' || !k) return '';
    const decipher = createDecipheriv('aes-256-gcm', k, Buffer.from(iv, 'base64'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(body, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    return ''; // secret key changed: the owner connects again
  }
}

// ---- config (cached for a minute per server instance) ----------------------

let cache: { at: number; value: MetaConfig } | null = null;

export function clearMetaConfigCache() {
  cache = null;
}

export async function loadMetaConfig(db: Db = getSupabaseAdminClient()): Promise<MetaConfig> {
  if (cache && Date.now() - cache.at < 60_000) return cache.value;

  const envToken = (process.env.META_ACCESS_TOKEN || '').trim();
  const envAccount = cleanId(process.env.META_AD_ACCOUNT_ID);
  const envPixel = cleanId(process.env.NEXT_PUBLIC_META_PIXEL_ID);
  const envCapi = (process.env.META_CAPI_TOKEN || '').trim();

  let row: any = null;
  try {
    const { data } = await db.from('owner_integrations').select('*').eq('id', 1).maybeSingle();
    row = data;
  } catch {
    row = null;
  }

  const appToken = decryptSecret(row?.meta_token_cipher);
  const useEnv = Boolean(envToken && envAccount);
  const value: MetaConfig = {
    token: useEnv ? envToken : appToken,
    adAccountId: useEnv ? envAccount : cleanId(row?.meta_ad_account_id),
    pixelId: envPixel || cleanId(row?.meta_pixel_id),
    capiToken: envCapi || decryptSecret(row?.meta_capi_token_cipher),
    source: useEnv ? 'env' : appToken ? 'app' : null,
    userName: useEnv ? null : row?.meta_user_name || null,
    adAccountName: useEnv ? null : row?.meta_ad_account_name || null,
    currency: row?.meta_currency || null,
    pixelName: envPixel ? null : row?.meta_pixel_name || null,
    tokenHint: useEnv ? `…${envToken.slice(-4)}` : row?.meta_token_hint || null,
    connectedAt: row?.meta_connected_at || null,
  };
  cache = { at: Date.now(), value };
  return value;
}

/** Public Pixel ID for the website (no secrets). */
export async function publicPixelId(): Promise<string> {
  const env = cleanId(process.env.NEXT_PUBLIC_META_PIXEL_ID);
  if (env) return env;
  return (await loadMetaConfig()).pixelId;
}

// ---- Graph API -------------------------------------------------------------

export function friendlyMetaError(message: string): string {
  if (/access token|session has expired|OAuth|Error validating|Invalid OAuth/i.test(message)) {
    return 'Meta did not accept this token. Make a new one and connect again.';
  }
  if (/permission|not authorized|\(#10\)|\(#200\)|\(#100\)/i.test(message)) {
    return 'This token cannot read that ad account. In Business settings, give the system user access to the ad account, tick ads_read, then make a new token.';
  }
  return message;
}

export async function graphGet<T>(path: string, params: Record<string, string>, token: string): Promise<T> {
  const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set('access_token', token);
  const res = await fetch(url, { signal: AbortSignal.timeout(15000), cache: 'no-store' });
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.error) throw new Error(friendlyMetaError(json?.error?.message || `Meta returned ${res.status}`));
  return json as T;
}

export interface MetaAdAccount { id: string; name: string; currency: string | null; active: boolean }
export interface MetaPixel { id: string; name: string; lastFired: string | null }

export function looksLikeToken(token: unknown): token is string {
  return typeof token === 'string' && TOKEN_RE.test(token.trim());
}

/** Checks a token and lists the ad accounts it can read. */
export async function inspectToken(token: string): Promise<{ userName: string | null; accounts: MetaAdAccount[] }> {
  const me = await graphGet<{ id?: string; name?: string }>('me', { fields: 'id,name' }, token);
  const list = await graphGet<{ data?: Array<{ account_id?: string; id?: string; name?: string; currency?: string; account_status?: number }> }>(
    'me/adaccounts',
    { fields: 'account_id,name,currency,account_status', limit: '100' },
    token,
  );
  const accounts = (list.data || [])
    .map((a) => ({ id: cleanId(a.account_id || a.id), name: a.name || 'Ad account', currency: a.currency || null, active: a.account_status === 1 }))
    .filter((a) => a.id);
  return { userName: me.name || null, accounts };
}

export async function listPixels(token: string, adAccountId: string): Promise<MetaPixel[]> {
  const json = await graphGet<{ data?: Array<{ id?: string; name?: string; last_fired_time?: string }> }>(
    `act_${adAccountId}/adspixels`,
    { fields: 'id,name,last_fired_time', limit: '50' },
    token,
  );
  return (json.data || []).map((p) => ({ id: cleanId(p.id), name: p.name || 'Pixel', lastFired: p.last_fired_time || null })).filter((p) => p.id);
}

// ---- saving ----------------------------------------------------------------

export async function saveIntegration(patch: Record<string, unknown>, db: Db = getSupabaseAdminClient()): Promise<void> {
  const { error } = await db.from('owner_integrations').upsert({ id: 1, ...patch, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  clearMetaConfigCache();
}

export const tokenHint = (token: string) => `…${token.trim().slice(-4)}`;
