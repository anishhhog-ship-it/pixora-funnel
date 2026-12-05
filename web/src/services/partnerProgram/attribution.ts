import { getSupabaseAdminClient } from '@/lib/supabase/server';
import {
  REFERRAL_COOKIE,
  VISITOR_COOKIE,
  verifyCookieValue,
} from '@/services/partnerProgram/attributionCookie';
import {
  firstPurchaseAttribution,
  pickAttributionTouch,
  resolveSettingsVersion,
  type ProgramConfig,
} from '@/services/partnerProgram/rules';

/**
 * Partner attribution (server only).
 *
 * Source of truth is the database: touches are written by the click route,
 * the customer's attribution is locked once at registration, and orders copy
 * it from the database. Nothing here accepts a partner id from the browser.
 */

type AdminDb = any;

export function attributionSecret(): string | null {
  const secret = process.env.ATTRIBUTION_COOKIE_SECRET || '';
  return secret.length >= 32 ? secret : null;
}

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

/** Verified visitor id and last touch id from the request cookies. */
export function readAttributionCookies(req: Request): { visitorId: string | null; touchId: string | null } {
  const secret = attributionSecret();
  if (!secret) return { visitorId: null, touchId: null };
  return {
    visitorId: verifyCookieValue(secret, VISITOR_COOKIE, readCookie(req, VISITOR_COOKIE)),
    touchId: verifyCookieValue(secret, REFERRAL_COOKIE, readCookie(req, REFERRAL_COOKIE)),
  };
}

export async function loadProgramSettings(db: AdminDb, at: Date = new Date()): Promise<{ versionId: string; config: ProgramConfig }> {
  const { data, error } = await db
    .from('partner_program_settings_versions')
    .select('id, effective_from, config')
    .lte('effective_from', at.toISOString())
    .order('effective_from', { ascending: false })
    .limit(5);
  if (error) throw new Error(`Could not load partner program settings: ${error.message}`);
  const version = resolveSettingsVersion(
    (data || []).map((v: any) => ({ id: v.id, effectiveFrom: v.effective_from, config: v.config })),
    at,
  );
  return { versionId: version.id, config: version.config };
}

// ---------------------------------------------------------------------------
// Events (append-only; duplicate event_id is a no-op)
// ---------------------------------------------------------------------------

export type AcquisitionEventType =
  | 'partner_landing_visit' | 'signup_started' | 'signup_completed' | 'business_profile_created'
  | 'funnel_draft_created' | 'funnel_preview_opened' | 'checkout_started' | 'payment_order_created'
  | 'payment_verified' | 'customer_activated' | 'refund_created' | 'chargeback_received';

export interface AcquisitionEventInput {
  eventId: string;
  type: AcquisitionEventType;
  visitorId?: string | null;
  authUserId?: string | null;
  partnerId?: string | null;
  touchId?: string | null;
  campaignId?: string | null;
  businessId?: string | null;
  orderId?: string | null;
  properties?: Record<string, unknown>;
}

/** Never throws: tracking must not break the user's flow. */
export async function recordAcquisitionEvent(input: AcquisitionEventInput, db: AdminDb = getSupabaseAdminClient()): Promise<void> {
  try {
    const { error } = await db.from('acquisition_events').insert({
      event_id: input.eventId.slice(0, 200),
      event_type: input.type,
      visitor_id: input.visitorId ?? null,
      auth_user_id: input.authUserId ?? null,
      partner_id: input.partnerId ?? null,
      touch_id: input.touchId ?? null,
      campaign_id: input.campaignId ?? null,
      business_id: input.businessId ?? null,
      order_id: input.orderId ?? null,
      properties: input.properties ?? {},
    });
    if (error && error.code !== '23505') console.warn('acquisition event not recorded:', input.type, error.message);
  } catch (err) {
    console.warn('acquisition event not recorded:', input.type, (err as Error)?.message);
  }
}

/** Attribution context of a signed-in user, for tagging events. */
export async function attributionContextForUser(db: AdminDb, userId: string) {
  const { data } = await db
    .from('customer_attributions')
    .select('id, partner_id, touch_id, status, referral_touches(campaign_id)')
    .eq('auth_user_id', userId)
    .maybeSingle();
  if (!data || data.status === 'ineligible') return { partnerId: null, touchId: null, campaignId: null };
  return { partnerId: data.partner_id, touchId: data.touch_id, campaignId: data.referral_touches?.campaign_id ?? null };
}

// ---------------------------------------------------------------------------
// Lock attribution at registration
// ---------------------------------------------------------------------------

export type ClaimResult =
  | { state: 'already_locked'; attributionId: string; status: string }
  | { state: 'locked'; attributionId: string; status: string; reason?: string }
  | { state: 'none'; reason: string };

/**
 * Lock the customer's partner attribution (once, ever). Uses the last eligible
 * partner click within the attribution window BEFORE the account was created.
 * Clicks after registration never change it.
 */
export async function claimAttributionForUser(
  req: Request,
  user: { id: string; created_at?: string | null },
): Promise<ClaimResult> {
  const db: AdminDb = getSupabaseAdminClient();

  const { data: existing } = await db
    .from('customer_attributions')
    .select('id, status')
    .eq('auth_user_id', user.id)
    .maybeSingle();
  if (existing) return { state: 'already_locked', attributionId: existing.id, status: existing.status };

  const { visitorId, touchId } = readAttributionCookies(req);
  if (!visitorId && !touchId) return { state: 'none', reason: 'no_referral' };

  const registeredAt = user.created_at ? new Date(user.created_at) : new Date();
  const { versionId, config } = await loadProgramSettings(db, registeredAt);
  const windowStart = new Date(registeredAt.getTime() - config.attributionWindowDays * 86_400_000).toISOString();

  // Candidate touches: this visitor's clicks in the window, plus the cookie touch.
  let query = db
    .from('referral_touches')
    .select('id, partner_id, campaign_id, created_at, partners(status)')
    .gte('created_at', windowStart)
    .lte('created_at', registeredAt.toISOString())
    .order('created_at', { ascending: false })
    .limit(50);
  if (visitorId && touchId) query = query.or(`visitor_id.eq.${visitorId},id.eq.${touchId}`);
  else if (visitorId) query = query.eq('visitor_id', visitorId);
  else query = query.eq('id', touchId);
  const { data: touches, error } = await query;
  if (error) throw new Error(`Touch lookup failed: ${error.message}`);

  const picked = pickAttributionTouch(
    (touches || []).map((t: any) => ({
      id: t.id,
      partnerId: t.partner_id,
      clickedAt: t.created_at,
      partnerActive: t.partners?.status === 'active',
    })),
    registeredAt,
    config.attributionWindowDays,
  );
  if (!picked) return { state: 'none', reason: 'no_eligible_click' };

  // Eligibility checks recorded on the row (kept for audit, not deleted).
  let status: 'eligible' | 'ineligible' | 'under_review' = 'eligible';
  let statusReason: string | null = null;

  const [{ data: selfMember }, { data: paidBefore }] = await Promise.all([
    db.from('partner_members').select('id').eq('partner_id', picked.partnerId).eq('auth_user_id', user.id).limit(1),
    db.from('sales_orders').select('id').eq('customer_id', user.id).eq('payment_status', 'VERIFIED').limit(1),
  ]);
  if (selfMember?.length) {
    status = 'ineligible';
    statusReason = 'self_referral';
  } else if (paidBefore?.length) {
    status = 'ineligible';
    statusReason = 'existing_customer';
  }

  const deadline = new Date(registeredAt.getTime() + config.firstPurchaseWindowDays * 86_400_000);
  const { data: inserted, error: insertErr } = await db
    .from('customer_attributions')
    .insert({
      auth_user_id: user.id,
      partner_id: picked.partnerId,
      touch_id: picked.id,
      rule: 'last_eligible_click',
      registered_at: registeredAt.toISOString(),
      first_purchase_deadline: deadline.toISOString(),
      settings_version_id: versionId,
      status,
      status_reason: statusReason,
    })
    .select('id, status')
    .maybeSingle();

  if (insertErr) {
    if (insertErr.code === '23505') {
      const { data: raced } = await db.from('customer_attributions').select('id, status').eq('auth_user_id', user.id).maybeSingle();
      if (raced) return { state: 'already_locked', attributionId: raced.id, status: raced.status };
    }
    throw new Error(`Could not lock attribution: ${insertErr.message}`);
  }

  const campaignId = (touches || []).find((t: any) => t.id === picked.id)?.campaign_id ?? null;
  await recordAcquisitionEvent({
    eventId: `signup_completed:${user.id}`,
    type: 'signup_completed',
    visitorId,
    authUserId: user.id,
    partnerId: status === 'ineligible' ? null : picked.partnerId,
    touchId: picked.id,
    campaignId,
    properties: { attributionStatus: status, reason: statusReason },
  }, db);

  return { state: 'locked', attributionId: inserted.id, status, reason: statusReason ?? undefined };
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

/**
 * Copy the customer's locked attribution onto a new order (from the DB only).
 * Sets attribution_status: none | eligible | ineligible | under_review.
 */
export async function attributeOrder(db: AdminDb, input: { orderId: string; userId: string; businessId: string }) {
  const { data: attribution } = await db
    .from('customer_attributions')
    .select('id, partner_id, status, status_reason, first_purchase_deadline, exception_deadline, registered_at, partners(status)')
    .eq('auth_user_id', input.userId)
    .maybeSingle();

  const set = (fields: Record<string, unknown>) =>
    db.from('sales_orders').update(fields).eq('id', input.orderId);

  if (!attribution) {
    await set({ attribution_status: 'none' });
    return { status: 'none' as const };
  }

  if (attribution.status === 'ineligible') {
    await set({ attribution_id: attribution.id, attribution_status: 'ineligible', attribution_reason: attribution.status_reason || 'attribution_ineligible' });
    return { status: 'ineligible' as const };
  }

  // First completed purchase only.
  const { data: earlierPaid } = await db
    .from('sales_orders')
    .select('id')
    .eq('customer_id', input.userId)
    .eq('payment_status', 'VERIFIED')
    .neq('id', input.orderId)
    .limit(1);
  if (earlierPaid?.length) {
    await set({ attribution_id: attribution.id, attribution_status: 'ineligible', attribution_reason: 'not_first_purchase' });
    return { status: 'ineligible' as const };
  }

  if (attribution.partners?.status !== 'active') {
    await set({ attribution_id: attribution.id, attribution_status: 'ineligible', attribution_reason: 'partner_not_active' });
    return { status: 'ineligible' as const };
  }

  // Possible duplicate account: same Google listing already paid for.
  let status: 'eligible' | 'under_review' = attribution.status === 'under_review' || attribution.status === 'disputed' ? 'under_review' : 'eligible';
  let reason: string | null = status === 'under_review' ? attribution.status_reason || 'attribution_under_review' : null;
  const { data: biz } = await db.from('businesses').select('google_place_id').eq('id', input.businessId).maybeSingle();
  if (biz?.google_place_id) {
    const { data: twins } = await db.from('businesses').select('id').eq('google_place_id', biz.google_place_id).neq('id', input.businessId).limit(10);
    const twinIds = (twins || []).map((t: any) => t.id);
    if (twinIds.length) {
      const { data: twinPaid } = await db.from('sales_orders').select('id').in('business_id', twinIds).eq('payment_status', 'VERIFIED').limit(1);
      if (twinPaid?.length) {
        status = 'under_review';
        reason = 'possible_duplicate_account';
      }
    }
  }

  await set({ partner_id: attribution.partner_id, attribution_id: attribution.id, attribution_status: status, attribution_reason: reason });
  return { status };
}

/**
 * Re-check the first-purchase window at payment time. Called after a payment
 * is verified; an expired window makes the order ineligible (unless an admin
 * exception extends it). Commission (later phase) only accrues on 'eligible'.
 */
export async function confirmOrderAttributionAtPayment(db: AdminDb, orderId: string, paidAt: Date) {
  const { data: order } = await db
    .from('sales_orders')
    .select('id, attribution_id, attribution_status, customer_attributions(registered_at, first_purchase_deadline, exception_deadline, exception_approved_by)')
    .eq('id', orderId)
    .maybeSingle();
  if (!order?.attribution_id || order.attribution_status !== 'eligible') return;
  const a = order.customer_attributions;
  if (!a) return;
  const windowDays = Math.round((Date.parse(a.first_purchase_deadline) - Date.parse(a.registered_at)) / 86_400_000);
  const exceptionOk = Boolean(a.exception_approved_by && a.exception_deadline && paidAt.getTime() <= Date.parse(a.exception_deadline));
  const decision = firstPurchaseAttribution({
    registeredAt: a.registered_at,
    paidAt,
    windowDays,
    isFirstPurchase: true,
    adminExceptionApproved: exceptionOk,
  });
  if (!decision.eligible) {
    await db.from('sales_orders').update({ attribution_status: 'ineligible', attribution_reason: decision.reason }).eq('id', orderId);
  }
}
