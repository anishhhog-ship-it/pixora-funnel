/**
 * Who an admin broadcast goes to, and what it says. Pure functions so the
 * rules can be tested without a database.
 */
import { normalizeBusinessCategory } from '@/config/businessCategories';
import { resolveFamily } from '@/config/universalCategories';

export type PlanFilter = 'all' | 'preview' | 'live';

export interface BroadcastAudience {
  /** Free text business type, e.g. "Home decor" or "Restaurant". Empty = every type. */
  category: string;
  city: string;
  plan: PlanFilter;
  /** Only businesses created in the last N days (0 = any time). */
  joinedWithinDays: number;
}

export interface BroadcastInput {
  title: string;
  message: string;
  link: string;
  audience: BroadcastAudience;
}

export const BROADCAST_LIMITS = { title: 80, message: 240, link: 300, text: 60 } as const;

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Internal paths (/dashboard/...) or https links only. */
export function cleanLink(raw: unknown): string {
  const value = text(raw, BROADCAST_LIMITS.link);
  if (!value) return '';
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : '';
  } catch {
    return '';
  }
}

export function parseAudience(raw: unknown): BroadcastAudience {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const plan = a.plan === 'preview' || a.plan === 'live' ? a.plan : 'all';
  const days = Number(a.joinedWithinDays);
  return {
    category: text(a.category, BROADCAST_LIMITS.text),
    city: text(a.city, BROADCAST_LIMITS.text),
    plan,
    joinedWithinDays: Number.isFinite(days) && days > 0 ? Math.min(Math.floor(days), 3650) : 0,
  };
}

export function parseBroadcast(body: unknown): { ok: true; value: BroadcastInput } | { ok: false; error: string } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const title = text(b.title, BROADCAST_LIMITS.title);
  const message = text(b.message, BROADCAST_LIMITS.message);
  if (title.length < 3) return { ok: false, error: 'Write a title (at least 3 characters).' };
  if (message.length < 5) return { ok: false, error: 'Write a message (at least 5 characters).' };
  const rawLink = text(b.link, BROADCAST_LIMITS.link);
  const link = cleanLink(rawLink);
  if (rawLink && !link) return { ok: false, error: 'Links must be a page on this site (starting with /) or an https:// address.' };
  return { ok: true, value: { title, message, link, audience: parseAudience(b.audience) } };
}

/** Does a business's type match the type the admin typed? */
export function categoryMatches(businessCategory: string | null | undefined, wanted: string): boolean {
  const want = wanted.trim().toLowerCase();
  if (!want) return true;
  const have = (businessCategory || '').trim().toLowerCase();
  if (!have) return false;
  if (have.includes(want) || want.includes(have)) return true;
  const wantFamily = resolveFamily(want);
  const haveFamily = resolveFamily(have);
  if (wantFamily && haveFamily) return wantFamily.id === haveFamily.id;
  if (wantFamily || haveFamily) return false;
  const wantCfg = normalizeBusinessCategory(want);
  return wantCfg.id !== 'other' && wantCfg.id === normalizeBusinessCategory(have).id;
}

export interface AudienceRow {
  category: string | null;
  city: string | null;
  plan_status: string | null;
  created_at: string | null;
}

export function inAudience(row: AudienceRow, audience: BroadcastAudience, now = Date.now()): boolean {
  if (audience.plan === 'live' && row.plan_status !== 'active') return false;
  if (audience.plan === 'preview' && row.plan_status !== 'draft') return false;
  if (audience.city && !(row.city || '').toLowerCase().includes(audience.city.toLowerCase())) return false;
  if (audience.joinedWithinDays > 0) {
    const created = Date.parse(row.created_at || '');
    if (!Number.isFinite(created) || now - created > audience.joinedWithinDays * 86_400_000) return false;
  }
  return categoryMatches(row.category, audience.category);
}

/** Expo push tokens look like ExponentPushToken[xxxx]. */
export function isExpoPushToken(token: string): boolean {
  return /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$/.test(token);
}
