import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { loadProgramSettings, recordAcquisitionEvent } from '@/services/partnerProgram/attribution';
import {
  commissionableRevenuePaise,
  commissionHoldReleaseAt,
  commissionMonth,
  computeCheckoutAmounts,
  computePayout,
  evaluateTrancheEligibility,
  finalizeApprovalBatch,
  reversalDeltaPaise,
  outstandingAdvancePaise,
  targetPayoutDate,
  tierForSequence,
  type CommissionTier,
  type ProgramConfig,
} from '@/services/partnerProgram/rules';

/**
 * Partner money ledgers (server only). Two separate books:
 *   - Commission: accrual -> (hold) -> approval (tier finalised) -> payout
 *   - Ad fund:    request -> decision -> disbursement -> spend reports -> balance
 * All maths comes from rules.ts. DB constraints make every write idempotent
 * and keep approved/paid history immutable.
 */

type AdminDb = any;
const db = (): AdminDb => getSupabaseAdminClient();

export class LedgerError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

// ===========================================================================
// COMMISSION
// ===========================================================================

interface OrderForCommission {
  id: string;
  partner_id: string | null;
  attribution_status: string | null;
  payment_status: string;
  is_test: boolean;
  fraud_flag: boolean;
  refund_status: string;
  chargeback_status: string;
  refunded_paise: number;
  amount_paise: number;
  verified_at: string | null;
  plan_slug: string;
  plan_snapshot: Record<string, any> | null;
}

const ORDER_COLUMNS =
  'id, partner_id, attribution_status, payment_status, is_test, fraud_flag, refund_status, chargeback_status, refunded_paise, amount_paise, verified_at, plan_slug, plan_snapshot';

/** Software revenue excl. GST/discount/NFC as recorded on the order (fallback: plan components). */
async function orderSoftwareNet(client: AdminDb, order: OrderForCommission): Promise<{ softwareNetPaise: number; gstPaise: number; source: string }> {
  const snap = order.plan_snapshot || {};
  if (Number.isInteger(snap.softwareNetPaise)) {
    return { softwareNetPaise: snap.softwareNetPaise, gstPaise: Number(snap.gstPaise || 0), source: 'order_snapshot' };
  }
  const { data: plan } = await client
    .from('commercial_plans')
    .select('software_component_paise, nfc_component_paise, gst_mode, gst_rate_bps, price_paise')
    .eq('slug', order.plan_slug)
    .maybeSingle();
  if (!plan) throw new LedgerError('Plan for order not found; cannot compute commission', 500);
  const nfc = Number(plan.nfc_component_paise || 0);
  const amounts = computeCheckoutAmounts({
    softwareComponentPaise: Number(plan.software_component_paise ?? Number(plan.price_paise) - nfc),
    nfcComponentPaise: nfc,
    gstMode: plan.gst_mode || 'none',
    gstRateBps: Number(plan.gst_rate_bps || 0),
  });
  return { softwareNetPaise: amounts.softwareNetPaise, gstPaise: amounts.gstPaise, source: 'plan_components_fallback' };
}

function orderIneligibility(order: OrderForCommission): string | null {
  if (order.payment_status !== 'VERIFIED') return 'payment_not_verified';
  if (!order.partner_id) return 'no_partner';
  if (order.attribution_status !== 'eligible') return `attribution_${order.attribution_status || 'unknown'}`;
  if (order.is_test) return 'test_payment';
  if (order.fraud_flag) return 'fraud_flag';
  if (order.refund_status === 'full') return 'fully_refunded';
  if (order.chargeback_status === 'lost') return 'chargeback_lost';
  return null;
}

/**
 * Create the (single) commission accrual for a paid, eligible order.
 * Provisional tier = position among the partner's live accruals that month;
 * it is finalised at approval. Safe to call repeatedly (unique per order).
 */
export async function accrueCommissionForOrder(orderId: string): Promise<{ state: 'created' | 'exists' | 'ineligible'; reason?: string }> {
  const client = db();
  const { data: order } = await client.from('sales_orders').select(ORDER_COLUMNS).eq('id', orderId).maybeSingle();
  if (!order) throw new LedgerError('Order not found', 404);

  const why = orderIneligibility(order);
  if (why) return { state: 'ineligible', reason: why };

  const { data: existing } = await client.from('partner_commission_entries').select('id').eq('order_id', orderId).eq('entry_type', 'accrual').maybeSingle();
  if (existing) return { state: 'exists' };

  const capturedAt = new Date(order.verified_at || Date.now());
  const { versionId, config } = await loadProgramSettings(client, capturedAt);
  const month = commissionMonth(capturedAt, config.timezone);
  const { softwareNetPaise, gstPaise, source } = await orderSoftwareNet(client, order);
  const commissionable = commissionableRevenuePaise({
    chargedPaise: Number(order.amount_paise),
    gstPaise,
    softwareNetPaise,
    refundedPaise: Number(order.refunded_paise || 0),
  });

  const { count } = await client
    .from('partner_commission_entries')
    .select('id', { count: 'exact', head: true })
    .eq('partner_id', order.partner_id)
    .eq('month_key', month)
    .eq('entry_type', 'accrual')
    .neq('status', 'reversed');
  const provisionalSequence = (count || 0) + 1;
  const { tierIndex, rateBps } = tierForSequence(provisionalSequence, config.commissionTiers);
  const holdUntil = commissionHoldReleaseAt(capturedAt, config.commissionHoldDays, config.customerRefundPeriodDays);

  const { error } = await client.from('partner_commission_entries').insert({
    partner_id: order.partner_id,
    order_id: order.id,
    entry_type: 'accrual',
    status: order.chargeback_status === 'open' ? 'on_hold' : 'pending',
    commissionable_paise: commissionable,
    rate_bps: rateBps,
    tier_index: tierIndex,
    month_key: month,
    month_sequence: provisionalSequence,
    amount_paise: Math.floor((commissionable * rateBps) / 10000),
    captured_at: capturedAt.toISOString(),
    hold_until: holdUntil.toISOString(),
    settings_version_id: versionId,
    calc_snapshot: {
      provisional: true,
      chargedPaise: Number(order.amount_paise),
      gstPaise,
      softwareNetPaise,
      softwareNetSource: source,
      refundedPaise: Number(order.refunded_paise || 0),
      tiers: config.commissionTiers,
      holdDays: config.commissionHoldDays,
      customerRefundPeriodDays: config.customerRefundPeriodDays,
    },
    idempotency_key: `accrual:${order.id}`,
  });
  if (error) {
    if (error.code === '23505') return { state: 'exists' };
    throw new LedgerError(`Could not record commission: ${error.message}`, 500);
  }

  // A verified sale may make the next ad-fund tranche eligible for review.
  await openTrancheForReviewIfEligible(order.partner_id).catch((e) => console.warn('tranche evaluation failed:', (e as Error).message));
  return { state: 'created' };
}

/**
 * Approve a partner's commissions for one month after the hold. The tier of
 * each newly approved sale = (sales already approved that month) + its rank
 * among this batch by capture time — so earlier approved sales are never
 * re-rated. Ineligible accruals found on the way are reversed (kept, not deleted).
 */
export async function approveMonth(input: { partnerId: string; monthKey: string; actorUserId: string | null; reason: string; now?: Date }) {
  const client = db();
  const now = input.now ?? new Date();
  const { data: entries, error } = await client
    .from('partner_commission_entries')
    .select('id, order_id, status, captured_at, hold_until, settings_version_id, calc_snapshot, commissionable_paise, sales_orders(' + ORDER_COLUMNS + ')')
    .eq('partner_id', input.partnerId)
    .eq('month_key', input.monthKey)
    .eq('entry_type', 'accrual');
  if (error) throw new LedgerError('Could not load commissions', 500);

  const frozenCount = (entries || []).filter((e: any) => e.status === 'approved' || e.status === 'paid').length;
  const candidates: any[] = [];
  const reversed: string[] = [];
  const skipped: Array<{ id: string; reason: string }> = [];

  for (const e of entries || []) {
    if (e.status !== 'pending') continue;
    const order = e.sales_orders as OrderForCommission;
    const why = orderIneligibility(order);
    if (why) {
      await client.from('partner_commission_entries').update({ status: 'reversed', reason: `Not eligible at approval: ${why}` }).eq('id', e.id);
      reversed.push(e.id);
      continue;
    }
    if (order.chargeback_status === 'open') { skipped.push({ id: e.id, reason: 'chargeback_open' }); continue; }
    if (Date.parse(e.hold_until) > now.getTime()) { skipped.push({ id: e.id, reason: 'hold_not_finished' }); continue; }
    candidates.push(e);
  }

  // Recompute commissionable revenue (refunds may have happened during the
  // hold), then finalise tiers for the batch via the central rules.
  const prepared: Array<{ entry: any; commissionable: number }> = [];
  for (const e of candidates) {
    const order = e.sales_orders as OrderForCommission;
    const { softwareNetPaise, gstPaise } = await orderSoftwareNet(client, order);
    prepared.push({
      entry: e,
      commissionable: commissionableRevenuePaise({
        chargedPaise: Number(order.amount_paise),
        gstPaise,
        softwareNetPaise,
        refundedPaise: Number(order.refunded_paise || 0),
      }),
    });
  }
  const tiers: CommissionTier[] = prepared[0]?.entry.calc_snapshot?.tiers;
  const finals = prepared.length
    ? finalizeApprovalBatch(frozenCount, prepared.map((p) => ({ id: p.entry.id, capturedAt: p.entry.captured_at, commissionablePaise: p.commissionable })), tiers)
    : [];
  const approved: Array<{ id: string; sequence: number; rateBps: number; amountPaise: number }> = [];

  for (const batchLine of finals) {
    const p = prepared.find((x) => x.entry.id === batchLine.id)!;
    const order = p.entry.sales_orders as OrderForCommission;
    // Each sale uses the tier table in force when it was paid (settings snapshot).
    const ownTiers: CommissionTier[] = p.entry.calc_snapshot?.tiers || tiers;
    const own = tierForSequence(batchLine.sequence, ownTiers);
    const f = { ...batchLine, tierIndex: own.tierIndex, rateBps: own.rateBps, amountPaise: Math.floor((p.commissionable * own.rateBps) / 10000) };
    const { error: upErr } = await client.from('partner_commission_entries').update({
      status: 'approved',
      commissionable_paise: p.commissionable,
      rate_bps: f.rateBps,
      tier_index: f.tierIndex,
      month_sequence: f.sequence,
      amount_paise: f.amountPaise,
      calc_snapshot: { ...p.entry.calc_snapshot, provisional: false, finalSequence: f.sequence, refundedPaise: Number(order.refunded_paise || 0), approvalReason: input.reason },
      approved_by: input.actorUserId,
      approved_at: now.toISOString(),
    }).eq('id', f.id).eq('status', 'pending');
    if (upErr) throw new LedgerError(`Could not approve commission ${f.id}: ${upErr.message}`, 500);
    approved.push({ id: f.id, sequence: f.sequence, rateBps: f.rateBps, amountPaise: f.amountPaise });
  }

  return { approved, reversed, skipped };
}

/** Admin status actions on a single accrual. */
export async function changeEntryStatus(input: { entryId: string; action: 'hold' | 'release' | 'dispute' | 'reverse'; reason: string }) {
  const client = db();
  const { data: entry } = await client.from('partner_commission_entries').select('id, status, entry_type').eq('id', input.entryId).maybeSingle();
  if (!entry) throw new LedgerError('Commission entry not found', 404);
  if (entry.entry_type !== 'accrual') throw new LedgerError('Only accruals can change status');

  const transitions: Record<string, { from: string[]; to: string }> = {
    hold: { from: ['pending', 'disputed'], to: 'on_hold' },
    release: { from: ['on_hold', 'disputed'], to: 'pending' },
    dispute: { from: ['pending', 'on_hold'], to: 'disputed' },
    reverse: { from: ['pending', 'on_hold', 'disputed'], to: 'reversed' },
  };
  const t = transitions[input.action];
  if (!t.from.includes(entry.status)) {
    throw new LedgerError(
      entry.status === 'approved' || entry.status === 'paid'
        ? 'This commission is already approved; post a reversal or adjustment instead'
        : `Cannot ${input.action} a ${entry.status} commission`,
      409,
    );
  }
  const { error } = await client.from('partner_commission_entries').update({ status: t.to, reason: input.reason }).eq('id', entry.id).eq('status', entry.status);
  if (error) throw new LedgerError(`Could not update: ${error.message}`, 500);
  return { from: entry.status, to: t.to };
}

/** Manual signed adjustment (approved immediately, nets into the next payout). */
export async function postAdjustment(input: { partnerId: string; amountPaise: number; monthKey: string; reason: string; actorUserId: string | null; orderId?: string | null }) {
  if (!Number.isInteger(input.amountPaise) || input.amountPaise === 0) throw new LedgerError('Adjustment must be a non-zero whole number of paise');
  const { data, error } = await db().from('partner_commission_entries').insert({
    partner_id: input.partnerId,
    order_id: input.orderId ?? null,
    entry_type: 'adjustment',
    status: 'approved',
    month_key: input.monthKey,
    amount_paise: input.amountPaise,
    reason: input.reason,
    idempotency_key: `adjustment:${crypto.randomUUID()}`,
    created_by: input.actorUserId,
    approved_by: input.actorUserId,
    approved_at: new Date().toISOString(),
  }).select('id').single();
  if (error) throw new LedgerError(`Could not post adjustment: ${error.message}`, 500);
  return data;
}

// ---------------------------------------------------------------------------
// Refunds and chargebacks
// ---------------------------------------------------------------------------

export type RefundKind = 'refund' | 'chargeback_opened' | 'chargeback_won' | 'chargeback_lost';

/**
 * Record a refund/chargeback on an order and correct commission:
 *  - before approval: provisional amount recalculated / accrual reversed
 *  - after approval or payout: a separate negative reversal entry
 * Idempotent per (idempotencyKey).
 */
export async function recordRefundOrChargeback(input: {
  orderId: string;
  kind: RefundKind;
  amountPaise: number;
  reference: string | null;
  idempotencyKey: string;
  reason: string;
  actorUserId: string | null;
}) {
  const client = db();
  if (!Number.isInteger(input.amountPaise) || input.amountPaise < 0) throw new LedgerError('Amount must be whole paise');

  const { data: order } = await client.from('sales_orders').select(ORDER_COLUMNS + ', customer_id, business_id').eq('id', input.orderId).maybeSingle();
  if (!order) throw new LedgerError('Order not found', 404);
  if (order.payment_status !== 'VERIFIED') throw new LedgerError('Only paid orders can be refunded or charged back', 409);

  const { error: evErr } = await client.from('order_refund_events').insert({
    order_id: order.id,
    kind: input.kind,
    amount_paise: input.amountPaise,
    reference: input.reference,
    idempotency_key: input.idempotencyKey,
    reason: input.reason,
    created_by: input.actorUserId,
  });
  if (evErr) {
    if (evErr.code === '23505') return { state: 'duplicate' as const };
    throw new LedgerError(`Could not record event: ${evErr.message}`, 500);
  }

  const charged = Number(order.amount_paise);
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  let refunded = Number(order.refunded_paise || 0);
  if (input.kind === 'refund' || input.kind === 'chargeback_lost') {
    refunded = Math.min(charged, refunded + (input.kind === 'chargeback_lost' && input.amountPaise === 0 ? charged : input.amountPaise));
    update.refunded_paise = refunded;
    update.refund_status = refunded >= charged ? 'full' : refunded > 0 ? 'partial' : 'none';
  }
  if (input.kind === 'chargeback_opened') update.chargeback_status = 'open';
  if (input.kind === 'chargeback_won') update.chargeback_status = 'won';
  if (input.kind === 'chargeback_lost') update.chargeback_status = 'lost';
  await client.from('sales_orders').update(update).eq('id', order.id);

  await recordAcquisitionEvent({
    eventId: `${input.kind.startsWith('chargeback') ? 'chargeback_received' : 'refund_created'}:${input.idempotencyKey}`,
    type: input.kind.startsWith('chargeback') ? 'chargeback_received' : 'refund_created',
    authUserId: order.customer_id,
    partnerId: order.partner_id,
    businessId: order.business_id,
    orderId: order.id,
    properties: { kind: input.kind, amountPaise: input.amountPaise },
  }, client);

  // Commission correction.
  const { data: accrual } = await client
    .from('partner_commission_entries')
    .select('id, partner_id, status, amount_paise, rate_bps, month_key, calc_snapshot')
    .eq('order_id', order.id)
    .eq('entry_type', 'accrual')
    .maybeSingle();
  if (!accrual) return { state: 'recorded' as const, commission: 'none' };

  if (input.kind === 'chargeback_opened') {
    if (accrual.status === 'pending') await client.from('partner_commission_entries').update({ status: 'on_hold', reason: 'Chargeback opened' }).eq('id', accrual.id);
    return { state: 'recorded' as const, commission: accrual.status === 'pending' ? 'held' : 'unchanged_until_outcome' };
  }
  if (input.kind === 'chargeback_won') {
    if (accrual.status === 'on_hold') await client.from('partner_commission_entries').update({ status: 'pending', reason: 'Chargeback won' }).eq('id', accrual.id);
    return { state: 'recorded' as const, commission: 'released' };
  }

  const { softwareNetPaise, gstPaise } = await orderSoftwareNet(client, { ...order, refunded_paise: refunded });
  const newCommissionable = commissionableRevenuePaise({ chargedPaise: charged, gstPaise, softwareNetPaise, refundedPaise: refunded });

  if (['pending', 'on_hold', 'disputed'].includes(accrual.status)) {
    if (newCommissionable === 0) {
      await client.from('partner_commission_entries').update({ status: 'reversed', reason: `${input.kind}: ${input.reason}` }).eq('id', accrual.id);
      return { state: 'recorded' as const, commission: 'reversed_before_approval' };
    }
    await client.from('partner_commission_entries').update({
      commissionable_paise: newCommissionable,
      amount_paise: Math.floor((newCommissionable * accrual.rate_bps) / 10000),
      calc_snapshot: { ...accrual.calc_snapshot, refundedPaise: refunded },
    }).eq('id', accrual.id);
    return { state: 'recorded' as const, commission: 'provisional_reduced' };
  }

  if (accrual.status === 'approved' || accrual.status === 'paid') {
    const { data: priorReversals } = await client
      .from('partner_commission_entries')
      .select('amount_paise')
      .eq('reversal_of', accrual.id)
      .eq('entry_type', 'reversal');
    const alreadyReversed = (priorReversals || []).reduce((s: number, r: any) => s + Number(r.amount_paise), 0);
    const delta = reversalDeltaPaise({
      newCommissionablePaise: newCommissionable,
      rateBps: accrual.rate_bps,
      accrualAmountPaise: Number(accrual.amount_paise),
      alreadyReversedPaise: alreadyReversed,
    });
    if (delta < 0) {
      const { error } = await client.from('partner_commission_entries').insert({
        partner_id: accrual.partner_id,
        order_id: order.id,
        entry_type: 'reversal',
        status: 'approved',
        month_key: commissionMonth(new Date(), 'Asia/Kolkata'),
        amount_paise: delta,
        reversal_of: accrual.id,
        reason: `${input.kind}: ${input.reason}`,
        calc_snapshot: { refundedPaise: refunded, newCommissionablePaise: newCommissionable, rateBps: accrual.rate_bps },
        idempotency_key: `reversal:${input.idempotencyKey}`,
        created_by: input.actorUserId,
        approved_by: input.actorUserId,
        approved_at: new Date().toISOString(),
      });
      if (error && error.code !== '23505') throw new LedgerError(`Could not post reversal: ${error.message}`, 500);
      return { state: 'recorded' as const, commission: 'reversal_posted', deltaPaise: delta };
    }
  }
  return { state: 'recorded' as const, commission: 'unchanged' };
}

// ---------------------------------------------------------------------------
// Payouts
// ---------------------------------------------------------------------------

export async function createPayout(input: {
  partnerId: string;
  periodMonth: string;
  tdsApplies: boolean;
  gstInvoiceReceived: boolean;
  gstInvoiceRef: string | null;
  reason: string;
  actorUserId: string | null;
}) {
  const client = db();
  const { data: partner } = await client.from('partners').select('id, gst_registered, bank_verified, pan, status').eq('id', input.partnerId).maybeSingle();
  if (!partner) throw new LedgerError('Partner not found', 404);
  if (!partner.bank_verified) throw new LedgerError('The agency bank account is not verified yet', 409);

  const { data: entries } = await client
    .from('partner_commission_entries')
    .select('id, amount_paise, month_key')
    .eq('partner_id', input.partnerId)
    .eq('status', 'approved')
    .is('payout_id', null)
    .lte('month_key', input.periodMonth);
  const gross = (entries || []).reduce((s: number, e: any) => s + Number(e.amount_paise), 0);
  if (gross <= 0) throw new LedgerError('Nothing payable for this period (after reversals and adjustments)', 409);

  const { config } = await loadProgramSettings(client);
  const breakdown = computePayout({
    grossCommissionPaise: gross,
    partnerGstRegistered: Boolean(partner.gst_registered),
    validGstInvoiceReceived: input.gstInvoiceReceived,
    gstOnCommissionRateBps: config.tax.gstOnCommissionRateBps,
    tdsApplies: input.tdsApplies,
    tdsRateBps: config.tax.tdsRateBps,
  });
  if (input.tdsApplies && config.tax.tdsRateBps === null) {
    throw new LedgerError('TDS applies but no TDS rate is configured. Ask your CA, then set it in program settings.', 409);
  }

  const { data: payout, error } = await client.from('partner_payouts').insert({
    partner_id: input.partnerId,
    period_month: input.periodMonth,
    gross_commission_paise: breakdown.grossCommissionPaise,
    gst_on_commission_paise: breakdown.gstOnCommissionPaise,
    tds_paise: breakdown.tdsPaise,
    net_payout_paise: breakdown.netPayoutPaise,
    tax_snapshot: { ...config.tax, warnings: breakdown.warnings, partnerGstRegistered: Boolean(partner.gst_registered), tdsApplies: input.tdsApplies },
    gst_invoice_received: input.gstInvoiceReceived,
    gst_invoice_ref: input.gstInvoiceRef,
    tds_provision: input.tdsApplies ? config.tax.tdsProvision : null,
    tds_certificate_status: input.tdsApplies ? 'pending' : 'not_applicable',
    target_payout_date: targetPayoutDate(input.periodMonth, config.payoutDayOfMonth),
    status: 'draft',
    reason: input.reason,
    created_by: input.actorUserId,
  }).select('*').single();
  if (error) throw new LedgerError(`Could not create payout: ${error.message}`, 500);

  const ids = (entries || []).map((e: any) => e.id);
  const { data: linked } = await client
    .from('partner_commission_entries')
    .update({ payout_id: payout.id })
    .in('id', ids)
    .is('payout_id', null)
    .eq('status', 'approved')
    .select('id');
  if ((linked || []).length !== ids.length) {
    await client.from('partner_commission_entries').update({ payout_id: null }).eq('payout_id', payout.id);
    await client.from('partner_payouts').update({ status: 'cancelled', reason: 'Concurrent payout detected; recreate' }).eq('id', payout.id);
    throw new LedgerError('Another payout claimed some of these commissions at the same time. Please retry.', 409);
  }
  return { payout, warnings: breakdown.warnings };
}

export async function transitionPayout(input: {
  payoutId: string;
  action: 'approve' | 'mark_paid' | 'mark_failed' | 'cancel' | 'tds_certificate_issued';
  actorUserId: string | null;
  reason: string;
  method?: 'NEFT' | 'IMPS';
  bankReference?: string;
  paidAt?: string;
}) {
  const client = db();
  const { data: payout } = await client.from('partner_payouts').select('*').eq('id', input.payoutId).maybeSingle();
  if (!payout) throw new LedgerError('Payout not found', 404);
  const now = new Date().toISOString();

  switch (input.action) {
    case 'approve':
      if (payout.status !== 'draft') throw new LedgerError('Only a draft payout can be approved', 409);
      await client.from('partner_payouts').update({ status: 'approved', approved_by: input.actorUserId, approved_at: now }).eq('id', payout.id).eq('status', 'draft');
      return { status: 'approved' };
    case 'mark_paid': {
      if (payout.status !== 'approved') throw new LedgerError('Only an approved payout can be marked paid', 409);
      if (!input.method || !input.bankReference) throw new LedgerError('Payment method and bank reference are required');
      const paidAt = input.paidAt && Number.isFinite(Date.parse(input.paidAt)) ? new Date(input.paidAt).toISOString() : now;
      const { error } = await client.from('partner_payouts').update({ status: 'paid', method: input.method, bank_reference: input.bankReference, paid_at: paidAt }).eq('id', payout.id).eq('status', 'approved');
      if (error) throw new LedgerError(`Could not mark paid: ${error.message}`, 500);
      await client.from('partner_commission_entries').update({ status: 'paid' }).eq('payout_id', payout.id).eq('status', 'approved');
      return { status: 'paid' };
    }
    case 'mark_failed':
    case 'cancel': {
      const allowed = input.action === 'cancel' ? ['draft', 'approved'] : ['approved'];
      if (!allowed.includes(payout.status)) throw new LedgerError(`Cannot ${input.action} a ${payout.status} payout`, 409);
      await client.from('partner_payouts').update({ status: input.action === 'cancel' ? 'cancelled' : 'failed', reason: `${payout.reason} | ${input.action}: ${input.reason}` }).eq('id', payout.id);
      await client.from('partner_commission_entries').update({ payout_id: null }).eq('payout_id', payout.id).eq('status', 'approved');
      return { status: input.action === 'cancel' ? 'cancelled' : 'failed' };
    }
    case 'tds_certificate_issued':
      if (payout.tds_certificate_status !== 'pending') throw new LedgerError('No TDS certificate is pending for this payout', 409);
      await client.from('partner_payouts').update({ tds_certificate_status: 'issued' }).eq('id', payout.id);
      return { status: payout.status };
  }
}

// ===========================================================================
// AD FUND
// ===========================================================================

export async function fundSummary(partnerId: string, client: AdminDb = db()) {
  const { data: entries } = await client.from('partner_fund_entries').select('entry_type, amount_paise').eq('partner_id', partnerId);
  const sum = (t: string) => (entries || []).filter((e: any) => e.entry_type === t).reduce((s: number, e: any) => s + Number(e.amount_paise), 0);
  const outstanding = outstandingAdvancePaise(
    (entries || [])
      .filter((e: any) => e.entry_type !== 'rollover')
      .map((e: any) => ({ type: e.entry_type, amountPaise: Number(e.amount_paise) })),
  );
  return {
    disbursedPaise: sum('disbursement'),
    approvedSpendPaise: sum('approved_spend'),
    returnedPaise: sum('unused_returned'),
    adjustmentsPaise: sum('adjustment'),
    rolledOverPaise: sum('rollover'),
    outstandingPaise: outstanding,
  };
}

function effectiveLimits(partner: any, config: ProgramConfig) {
  return {
    maxOutstandingPaise: partner.max_outstanding_fund_paise ?? config.maxOutstandingAdFundPaise,
    maxAllowedCpaPaise: partner.max_allowed_cpa_paise ?? config.maxAllowedCpaPaise,
  };
}

async function verifiedSalesStats(client: AdminDb, partnerId: string, since: string | null) {
  let q = client.from('partner_commission_entries').select('id', { count: 'exact', head: true })
    .eq('partner_id', partnerId).eq('entry_type', 'accrual').neq('status', 'reversed');
  const { count: total } = await q;
  q = client.from('partner_commission_entries').select('id', { count: 'exact', head: true })
    .eq('partner_id', partnerId).eq('entry_type', 'accrual').neq('status', 'reversed');
  if (since) q = q.gt('captured_at', since);
  const { count: sinceCount } = await q;
  const { count: openIssues } = await client.from('sales_orders').select('id', { count: 'exact', head: true })
    .eq('partner_id', partnerId).or('chargeback_status.eq.open,refund_status.eq.partial');
  return { total: total || 0, sinceLastTranche: sinceCount || 0, openIssues: openIssues || 0 };
}

/** Build the eligibility snapshot used for tranche review and admin decisions. */
export async function trancheEligibility(partnerId: string, client: AdminDb = db()) {
  const { data: partner } = await client.from('partners').select('*').eq('id', partnerId).maybeSingle();
  if (!partner) throw new LedgerError('Partner not found', 404);
  const { config } = await loadProgramSettings(client);
  const summary = await fundSummary(partnerId, client);
  const { data: lastDisbursement } = await client.from('partner_fund_entries').select('created_at')
    .eq('partner_id', partnerId).eq('entry_type', 'disbursement').order('created_at', { ascending: false }).limit(1).maybeSingle();
  const stats = await verifiedSalesStats(client, partnerId, lastDisbursement?.created_at ?? null);
  const limits = effectiveLimits(partner, config);
  const evaluation = evaluateTrancheEligibility({
    partnerStatus: partner.status,
    fundingStatus: partner.funding_status,
    verifiedSalesSinceLastTranche: lastDisbursement ? stats.sinceLastTranche : 0,
    outstandingAdvancePaise: summary.outstandingPaise,
    nextTranchePaise: config.trancheAdFundPaise,
    maxOutstandingPaise: limits.maxOutstandingPaise,
    approvedSpendPaise: summary.approvedSpendPaise,
    verifiedSalesTotal: stats.total,
    maxAllowedCpaPaise: limits.maxAllowedCpaPaise,
    openRefundsOrChargebacks: stats.openIssues,
  });
  if (!lastDisbursement) evaluation.blockers.unshift('Initial advance not disbursed yet');
  return {
    ...evaluation,
    eligibleForReview: evaluation.eligibleForReview && Boolean(lastDisbursement),
    snapshot: { ...summary, ...stats, ...limits, trancheAdFundPaise: config.trancheAdFundPaise, evaluatedAt: new Date().toISOString() },
  };
}

/** After a verified sale: open a tranche request for ADMIN REVIEW (never auto-paid). */
export async function openTrancheForReviewIfEligible(partnerId: string) {
  const client = db();
  const result = await trancheEligibility(partnerId, client);
  if (!result.eligibleForReview) return { opened: false, blockers: result.blockers };
  const { config } = await loadProgramSettings(client);
  const { error } = await client.from('partner_fund_requests').insert({
    partner_id: partnerId,
    kind: 'tranche',
    requested_paise: config.trancheAdFundPaise,
    status: 'eligible',
    eligibility_snapshot: { ...result.snapshot, cpaPaise: result.cpaPaise, trigger: 'verified_sale' },
    note: 'Opened automatically after a verified attributed sale; requires admin review.',
  });
  if (error && error.code !== '23505') throw new LedgerError(`Could not open tranche request: ${error.message}`, 500);
  return { opened: !error };
}

export async function grantInitialAdvance(input: { partnerId: string; amountPaise?: number; reason: string; actorUserId: string | null }) {
  const client = db();
  const { config } = await loadProgramSettings(client);
  const amount = input.amountPaise ?? config.initialAdFundPaise;
  if (!Number.isInteger(amount) || amount <= 0) throw new LedgerError('Initial advance must be a positive whole number of paise');
  const { data: partner } = await client.from('partners').select('status, verification_status').eq('id', input.partnerId).maybeSingle();
  if (!partner) throw new LedgerError('Partner not found', 404);
  if (!['approved', 'active'].includes(partner.status) || partner.verification_status !== 'verified') {
    throw new LedgerError('The agency must be approved and identity-verified before the initial advance', 409);
  }
  const { data, error } = await client.from('partner_fund_requests').insert({
    partner_id: input.partnerId,
    kind: 'initial',
    requested_paise: amount,
    approved_paise: amount,
    status: 'approved',
    decided_by: input.actorUserId,
    decided_at: new Date().toISOString(),
    decision_reason: input.reason,
  }).select('*').single();
  if (error) {
    if (error.code === '23505') throw new LedgerError('This agency already has an initial advance or an open funding request', 409);
    throw new LedgerError(`Could not grant: ${error.message}`, 500);
  }
  return data;
}

export async function decideFundRequest(input: { requestId: string; decision: 'approve' | 'partial' | 'reject'; approvedPaise?: number; reason: string; actorUserId: string | null }) {
  const client = db();
  const { data: req } = await client.from('partner_fund_requests').select('*').eq('id', input.requestId).maybeSingle();
  if (!req) throw new LedgerError('Request not found', 404);
  if (!['requested', 'eligible'].includes(req.status)) throw new LedgerError(`Request is already ${req.status}`, 409);

  let approved: number | null = null;
  let status: string;
  if (input.decision === 'reject') status = 'rejected';
  else {
    approved = input.decision === 'approve' ? Number(req.requested_paise) : Number(input.approvedPaise);
    if (!Number.isInteger(approved) || approved <= 0 || approved > Number(req.requested_paise)) {
      throw new LedgerError('Approved amount must be between 1 paisa and the requested amount');
    }
    status = approved === Number(req.requested_paise) ? 'approved' : 'partially_approved';
    const elig = await trancheEligibility(req.partner_id, client);
    const max = elig.snapshot.maxOutstandingPaise;
    if (max !== null && elig.snapshot.outstandingPaise + approved > max) {
      throw new LedgerError('Approving this would exceed the maximum outstanding ad-fund balance', 409);
    }
  }
  const { error } = await client.from('partner_fund_requests').update({
    status,
    approved_paise: approved,
    decided_by: input.actorUserId,
    decided_at: new Date().toISOString(),
    decision_reason: input.reason,
    updated_at: new Date().toISOString(),
  }).eq('id', req.id).in('status', ['requested', 'eligible']);
  if (error) throw new LedgerError(`Could not decide: ${error.message}`, 500);
  return { status, approvedPaise: approved };
}

export async function disburseFundRequest(input: { requestId: string; reference: string; reason: string; actorUserId: string | null }) {
  const client = db();
  const { data: req } = await client.from('partner_fund_requests').select('*').eq('id', input.requestId).maybeSingle();
  if (!req) throw new LedgerError('Request not found', 404);
  if (!['approved', 'partially_approved'].includes(req.status)) throw new LedgerError('Only an approved request can be disbursed', 409);
  const { data: partner } = await client.from('partners').select('funding_status, status').eq('id', req.partner_id).maybeSingle();
  if (partner?.funding_status === 'on_hold' || partner?.funding_status === 'paused' || ['suspended', 'terminated'].includes(partner?.status)) {
    throw new LedgerError('Funding for this agency is on hold, paused or suspended', 409);
  }
  const { error } = await client.from('partner_fund_entries').insert({
    partner_id: req.partner_id,
    entry_type: 'disbursement',
    amount_paise: req.approved_paise,
    request_id: req.id,
    reference: input.reference,
    reason: input.reason,
    created_by: input.actorUserId,
  });
  if (error) {
    if (error.code === '23505') throw new LedgerError('This request was already disbursed', 409);
    throw new LedgerError(`Could not disburse: ${error.message}`, 500);
  }
  await client.from('partner_fund_requests').update({ status: 'disbursed', updated_at: new Date().toISOString() }).eq('id', req.id);
  if (partner?.funding_status === 'not_started') await client.from('partners').update({ funding_status: 'active' }).eq('id', req.partner_id);
  if (partner?.status === 'approved') await client.from('partners').update({ status: 'active' }).eq('id', req.partner_id);
  return { disbursedPaise: req.approved_paise };
}

export async function reviewSpendReport(input: { reportId: string; decision: 'approve' | 'reject' | 'needs_info'; approvedSpendPaise?: number; reason: string; actorUserId: string | null }) {
  const client = db();
  const { data: report } = await client.from('partner_spend_reports').select('*').eq('id', input.reportId).maybeSingle();
  if (!report) throw new LedgerError('Spend report not found', 404);
  if (!['submitted', 'needs_info'].includes(report.status)) throw new LedgerError(`Report is already ${report.status}`, 409);

  if (input.decision !== 'approve') {
    await client.from('partner_spend_reports').update({
      status: input.decision === 'reject' ? 'rejected' : 'needs_info',
      reviewed_by: input.actorUserId,
      reviewed_at: new Date().toISOString(),
      review_reason: input.reason,
      updated_at: new Date().toISOString(),
    }).eq('id', report.id);
    return { status: input.decision === 'reject' ? 'rejected' : 'needs_info' };
  }

  const approved = input.approvedSpendPaise ?? Number(report.reported_spend_paise);
  if (!Number.isInteger(approved) || approved < 0 || approved > Number(report.reported_spend_paise)) {
    throw new LedgerError('Approved spend must be between 0 and the reported amount');
  }
  await client.from('partner_spend_reports').update({
    status: 'approved',
    approved_spend_paise: approved,
    reviewed_by: input.actorUserId,
    reviewed_at: new Date().toISOString(),
    review_reason: input.reason,
    updated_at: new Date().toISOString(),
  }).eq('id', report.id);
  if (approved > 0) {
    const { error } = await client.from('partner_fund_entries').insert({
      partner_id: report.partner_id,
      entry_type: 'approved_spend',
      amount_paise: approved,
      spend_report_id: report.id,
      reason: input.reason,
      created_by: input.actorUserId,
    });
    if (error && error.code !== '23505') throw new LedgerError(`Could not record spend: ${error.message}`, 500);
  }
  const summary = await fundSummary(report.partner_id, client);
  return { status: 'approved', approvedSpendPaise: approved, outstandingPaise: summary.outstandingPaise, overspent: summary.outstandingPaise < 0 };
}

export async function recordFundEntry(input: { partnerId: string; type: 'unused_returned' | 'rollover' | 'adjustment'; amountPaise: number; reference: string | null; reason: string; actorUserId: string | null }) {
  if (!Number.isInteger(input.amountPaise)) throw new LedgerError('Amount must be whole paise');
  const { data, error } = await db().from('partner_fund_entries').insert({
    partner_id: input.partnerId,
    entry_type: input.type,
    amount_paise: input.amountPaise,
    reference: input.reference,
    reason: input.reason,
    created_by: input.actorUserId,
  }).select('id').single();
  if (error) throw new LedgerError(`Could not record: ${error.message}`, 400);
  return data;
}

/** Catch-up: accrue commission for paid, eligible orders that have none yet. */
export async function sweepMissingAccruals(limit = 200) {
  const client = db();
  const { data: orders } = await client
    .from('sales_orders')
    .select('id')
    .eq('payment_status', 'VERIFIED')
    .eq('attribution_status', 'eligible')
    .eq('is_test', false)
    .not('partner_id', 'is', null)
    .order('verified_at', { ascending: false })
    .limit(limit);
  const results = { created: 0, exists: 0, ineligible: 0, failed: 0 };
  for (const o of orders || []) {
    try {
      const r = await accrueCommissionForOrder(o.id);
      results[r.state] += 1;
    } catch {
      results.failed += 1;
    }
  }
  return results;
}
