/**
 * Agency Growth Partner Program — central business rules.
 *
 * Every commission, tier, hold, attribution-window, ad-fund and payout
 * calculation lives here as a pure function. Server routes and SQL callers
 * use these; UI components must never re-implement them.
 *
 * Conventions:
 * - All money is integer paise. Results are rounded DOWN (floor) so the
 *   program never over-pays by a rounding paisa.
 * - Rates are basis points (1000 bps = 10%).
 * - No tax rate is hardcoded: tax inputs come from admin-configured settings.
 */

export interface CommissionTier {
  fromSale: number;
  toSale: number | null;
  rateBps: number;
}

export interface ProgramTaxConfig {
  gstOnCommissionRateBps: number | null;
  tdsRateBps: number | null;
  tdsAnnualThresholdPaise: number | null;
  tdsProvision: string | null;
  reviewedByCa: boolean;
}

export interface ProgramConfig {
  commissionTiers: CommissionTier[];
  tierResetPeriod: 'calendar_month';
  timezone: string;
  attributionWindowDays: number;
  firstPurchaseWindowDays: number;
  commissionHoldDays: number;
  customerRefundPeriodDays: number;
  initialAdFundPaise: number;
  trancheAdFundPaise: number;
  maxOutstandingAdFundPaise: number | null;
  maxAllowedCpaPaise: number | null;
  payoutDayOfMonth: number;
  tax: ProgramTaxConfig;
}

export interface SettingsVersion {
  id: string;
  effectiveFrom: string;
  config: ProgramConfig;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const toMs = (value: string | Date) => (value instanceof Date ? value.getTime() : new Date(value).getTime());
const floorDiv = (a: number, b: number) => Math.floor(a / b);

function assertPaise(name: string, value: number) {
  if (!Number.isInteger(value) || value < 0) throw new Error(`${name} must be a non-negative integer (paise)`);
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

/** The settings version in force at `at` (latest effective_from <= at). */
export function resolveSettingsVersion(versions: SettingsVersion[], at: string | Date): SettingsVersion {
  const atMs = toMs(at);
  const eligible = versions
    .filter((v) => toMs(v.effectiveFrom) <= atMs)
    .sort((a, b) => toMs(b.effectiveFrom) - toMs(a.effectiveFrom));
  if (!eligible.length) throw new Error('No partner program settings are in effect for this date');
  return eligible[0];
}

/** Validates tiers are contiguous from sale 1 with only the last open-ended. */
export function validateTiers(tiers: CommissionTier[]): string[] {
  const errors: string[] = [];
  if (!tiers.length) return ['At least one commission tier is required'];
  let expectedFrom = 1;
  tiers.forEach((tier, i) => {
    const isLast = i === tiers.length - 1;
    if (tier.fromSale !== expectedFrom) errors.push(`Tier ${i + 1} must start at sale ${expectedFrom}`);
    if (!Number.isInteger(tier.rateBps) || tier.rateBps < 0 || tier.rateBps > 10000) errors.push(`Tier ${i + 1} rate must be 0–10000 bps`);
    if (isLast) {
      if (tier.toSale !== null) errors.push('The last tier must be open-ended (toSale = null)');
    } else {
      if (tier.toSale === null || tier.toSale < tier.fromSale) errors.push(`Tier ${i + 1} needs a valid end sale`);
      else expectedFrom = tier.toSale + 1;
    }
  });
  return errors;
}

// ---------------------------------------------------------------------------
// Pricing, GST and commissionable revenue
// ---------------------------------------------------------------------------

export type GstMode = 'none' | 'inclusive' | 'exclusive';

export interface PlanPricing {
  softwareComponentPaise: number;
  nfcComponentPaise: number;
  gstMode: GstMode;
  gstRateBps: number;
}

export interface CheckoutAmounts {
  listPaise: number;
  discountPaise: number;
  /** Taxable value after discount, excluding GST. */
  taxableValuePaise: number;
  gstPaise: number;
  /** What the customer is charged. */
  chargedPaise: number;
  softwareNetPaise: number;
  nfcNetPaise: number;
}

/**
 * Amounts for a checkout. Discounts reduce the list price before tax and are
 * spread across software and NFC in proportion to their list values.
 */
export function computeCheckoutAmounts(plan: PlanPricing, discountPaise = 0): CheckoutAmounts {
  assertPaise('softwareComponentPaise', plan.softwareComponentPaise);
  assertPaise('nfcComponentPaise', plan.nfcComponentPaise);
  assertPaise('discountPaise', discountPaise);
  const listPaise = plan.softwareComponentPaise + plan.nfcComponentPaise;
  const discount = Math.min(discountPaise, listPaise);
  const afterDiscount = listPaise - discount;
  const rate = plan.gstMode === 'none' ? 0 : plan.gstRateBps;

  let taxable: number;
  let gst: number;
  if (plan.gstMode === 'inclusive' && rate > 0) {
    taxable = floorDiv(afterDiscount * 10000, 10000 + rate);
    gst = afterDiscount - taxable;
  } else if (plan.gstMode === 'exclusive' && rate > 0) {
    taxable = afterDiscount;
    gst = floorDiv(afterDiscount * rate, 10000);
  } else {
    taxable = afterDiscount;
    gst = 0;
  }

  const softwareNet = listPaise === 0 ? 0 : floorDiv(taxable * plan.softwareComponentPaise, listPaise);
  return {
    listPaise,
    discountPaise: discount,
    taxableValuePaise: taxable,
    gstPaise: gst,
    chargedPaise: taxable + gst,
    softwareNetPaise: softwareNet,
    nfcNetPaise: taxable - softwareNet,
  };
}

export interface OrderRevenueSnapshot {
  chargedPaise: number;
  gstPaise: number;
  softwareNetPaise: number;
  /** Total refunded to the customer (gross, incl. any GST). */
  refundedPaise?: number;
}

/**
 * Commissionable revenue = software component, excluding GST actually charged,
 * discounts and the NFC component, reduced pro-rata by any refund.
 */
export function commissionableRevenuePaise(order: OrderRevenueSnapshot): number {
  assertPaise('chargedPaise', order.chargedPaise);
  assertPaise('gstPaise', order.gstPaise);
  assertPaise('softwareNetPaise', order.softwareNetPaise);
  const refunded = Math.min(order.refundedPaise ?? 0, order.chargedPaise);
  if (order.chargedPaise === 0 || refunded >= order.chargedPaise) return 0;
  return floorDiv(order.softwareNetPaise * (order.chargedPaise - refunded), order.chargedPaise);
}

// ---------------------------------------------------------------------------
// Tiers and monthly commission
// ---------------------------------------------------------------------------

/** Tier for the Nth eligible sale of the month (incremental, never retroactive). */
export function tierForSequence(sequence: number, tiers: CommissionTier[]): { tierIndex: number; rateBps: number } {
  if (!Number.isInteger(sequence) || sequence < 1) throw new Error('Sale sequence starts at 1');
  const index = tiers.findIndex((t) => sequence >= t.fromSale && (t.toSale === null || sequence <= t.toSale));
  if (index < 0) throw new Error(`No commission tier covers sale ${sequence}`);
  return { tierIndex: index, rateBps: tiers[index].rateBps };
}

/** 'YYYY-MM' of the payment capture date in the program timezone. */
export function commissionMonth(capturedAt: string | Date, timezone = 'Asia/Kolkata'): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit' })
    .formatToParts(new Date(toMs(capturedAt)));
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  return `${year}-${month}`;
}

export interface EligibleSale {
  orderId: string;
  capturedAt: string;
  commissionablePaise: number;
}

export interface CommissionLine extends EligibleSale {
  month: string;
  sequence: number;
  tierIndex: number;
  rateBps: number;
  commissionPaise: number;
}

/**
 * Assign month, sequence, tier and commission to a partner's eligible sales.
 * Only pass sales that are still eligible (paid, not refunded during
 * validation, not test/fraud/duplicate). Ordering is by capture time, then
 * order id, so the result is deterministic.
 */
export function assignMonthlyCommission(sales: EligibleSale[], tiers: CommissionTier[], timezone = 'Asia/Kolkata'): CommissionLine[] {
  const tierErrors = validateTiers(tiers);
  if (tierErrors.length) throw new Error(tierErrors.join('; '));
  const sorted = [...sales].sort((a, b) => toMs(a.capturedAt) - toMs(b.capturedAt) || a.orderId.localeCompare(b.orderId));
  const counters = new Map<string, number>();
  return sorted.map((sale) => {
    assertPaise('commissionablePaise', sale.commissionablePaise);
    const month = commissionMonth(sale.capturedAt, timezone);
    const sequence = (counters.get(month) ?? 0) + 1;
    counters.set(month, sequence);
    const { tierIndex, rateBps } = tierForSequence(sequence, tiers);
    return {
      ...sale,
      month,
      sequence,
      tierIndex,
      rateBps,
      commissionPaise: floorDiv(sale.commissionablePaise * rateBps, 10000),
    };
  });
}

/**
 * Final tiers for a batch approved now. Sales approved earlier in the month
 * keep their frozen rates; this batch continues numbering after them, in
 * capture order. Higher tiers therefore never re-rate earlier approved sales.
 */
export function finalizeApprovalBatch(
  alreadyApprovedThisMonth: number,
  batch: Array<{ id: string; capturedAt: string; commissionablePaise: number }>,
  tiers: CommissionTier[],
): Array<{ id: string; sequence: number; tierIndex: number; rateBps: number; amountPaise: number }> {
  if (!Number.isInteger(alreadyApprovedThisMonth) || alreadyApprovedThisMonth < 0) throw new Error('alreadyApprovedThisMonth must be >= 0');
  return [...batch]
    .sort((a, b) => toMs(a.capturedAt) - toMs(b.capturedAt) || a.id.localeCompare(b.id))
    .map((sale, i) => {
      assertPaise('commissionablePaise', sale.commissionablePaise);
      const sequence = alreadyApprovedThisMonth + i + 1;
      const { tierIndex, rateBps } = tierForSequence(sequence, tiers);
      return { id: sale.id, sequence, tierIndex, rateBps, amountPaise: floorDiv(sale.commissionablePaise * rateBps, 10000) };
    });
}

/**
 * Reversal needed after a refund on an APPROVED/PAID commission: the negative
 * amount that brings (accrual + earlier reversals) down to what is still owed.
 * Returns 0 when nothing more needs reversing.
 */
export function reversalDeltaPaise(input: { newCommissionablePaise: number; rateBps: number; accrualAmountPaise: number; alreadyReversedPaise: number }): number {
  const entitled = floorDiv(input.newCommissionablePaise * input.rateBps, 10000);
  const delta = entitled - (input.accrualAmountPaise + input.alreadyReversedPaise);
  return delta < 0 ? delta : 0;
}

/** When a commission can leave the validation hold. */
export function commissionHoldReleaseAt(capturedAt: string | Date, holdDays: number, customerRefundPeriodDays = 0): Date {
  const days = Math.max(holdDays, customerRefundPeriodDays);
  return new Date(toMs(capturedAt) + days * DAY_MS);
}

// ---------------------------------------------------------------------------
// Attribution windows
// ---------------------------------------------------------------------------

export interface ReferralTouch {
  id: string;
  partnerId: string;
  clickedAt: string;
  partnerActive: boolean;
}

/** Last eligible partner click within the window before registration. */
export function pickAttributionTouch(touches: ReferralTouch[], registeredAt: string | Date, windowDays: number): ReferralTouch | null {
  const regMs = toMs(registeredAt);
  const windowMs = windowDays * DAY_MS;
  const eligible = touches
    .filter((t) => t.partnerActive)
    .filter((t) => {
      const clickMs = toMs(t.clickedAt);
      return clickMs <= regMs && regMs - clickMs <= windowMs;
    })
    .sort((a, b) => toMs(b.clickedAt) - toMs(a.clickedAt));
  return eligible[0] ?? null;
}

export type PurchaseAttributionDecision =
  | { eligible: true }
  | { eligible: false; reason: 'not_first_purchase' | 'purchase_window_expired' | 'purchase_before_registration' };

/** First completed purchase within the post-registration window (or admin exception). */
export function firstPurchaseAttribution(input: {
  registeredAt: string | Date;
  paidAt: string | Date;
  windowDays: number;
  isFirstPurchase: boolean;
  adminExceptionApproved?: boolean;
}): PurchaseAttributionDecision {
  if (!input.isFirstPurchase) return { eligible: false, reason: 'not_first_purchase' };
  const regMs = toMs(input.registeredAt);
  const paidMs = toMs(input.paidAt);
  if (paidMs < regMs) return { eligible: false, reason: 'purchase_before_registration' };
  if (paidMs - regMs > input.windowDays * DAY_MS && !input.adminExceptionApproved) {
    return { eligible: false, reason: 'purchase_window_expired' };
  }
  return { eligible: true };
}

// ---------------------------------------------------------------------------
// Ad fund
// ---------------------------------------------------------------------------

export interface TrancheEligibilityInput {
  partnerStatus: string;
  fundingStatus: string;
  verifiedSalesSinceLastTranche: number;
  outstandingAdvancePaise: number;
  nextTranchePaise: number;
  maxOutstandingPaise: number | null;
  approvedSpendPaise: number;
  verifiedSalesTotal: number;
  maxAllowedCpaPaise: number | null;
  openRefundsOrChargebacks: number;
}

/** Whether the next tranche may be PUT UP FOR ADMIN REVIEW (never auto-paid). */
export function evaluateTrancheEligibility(input: TrancheEligibilityInput): { eligibleForReview: boolean; blockers: string[]; cpaPaise: number | null } {
  const blockers: string[] = [];
  if (input.partnerStatus !== 'active') blockers.push(`Partner status is ${input.partnerStatus}`);
  if (input.fundingStatus !== 'active') blockers.push(`Funding status is ${input.fundingStatus}`);
  if (input.verifiedSalesSinceLastTranche < 1) blockers.push('No new verified sale since the last tranche');
  if (input.maxOutstandingPaise !== null && input.outstandingAdvancePaise + input.nextTranchePaise > input.maxOutstandingPaise) {
    blockers.push('Would exceed the maximum outstanding ad-fund balance');
  }
  const cpaPaise = input.verifiedSalesTotal > 0 ? floorDiv(input.approvedSpendPaise, input.verifiedSalesTotal) : null;
  if (input.maxAllowedCpaPaise !== null && cpaPaise !== null && cpaPaise > input.maxAllowedCpaPaise) {
    blockers.push('CPA is above the allowed ceiling');
  }
  if (input.openRefundsOrChargebacks > 0) blockers.push('Open refunds or chargebacks need review');
  return { eligibleForReview: blockers.length === 0, blockers, cpaPaise };
}

/** Outstanding advance = disbursed − approved spend − returned (± adjustments). */
export function outstandingAdvancePaise(entries: Array<{ type: 'disbursement' | 'approved_spend' | 'unused_returned' | 'adjustment'; amountPaise: number }>): number {
  return entries.reduce((sum, e) => {
    if (e.type === 'disbursement') return sum + e.amountPaise;
    if (e.type === 'approved_spend' || e.type === 'unused_returned') return sum - e.amountPaise;
    return sum + e.amountPaise; // adjustment is signed
  }, 0);
}

// ---------------------------------------------------------------------------
// Payout and tax (rates come from admin settings reviewed by the CA)
// ---------------------------------------------------------------------------

export interface PayoutInput {
  grossCommissionPaise: number;
  partnerGstRegistered: boolean;
  validGstInvoiceReceived: boolean;
  gstOnCommissionRateBps: number | null;
  tdsApplies: boolean;
  tdsRateBps: number | null;
}

export interface PayoutBreakdown {
  grossCommissionPaise: number;
  gstOnCommissionPaise: number;
  tdsPaise: number;
  netPayoutPaise: number;
  warnings: string[];
}

/**
 * gross + GST on commission (only for a GST-registered agency with a valid
 * invoice) − TDS withheld (computed on the gross commission, excluding GST).
 * TDS is a withholding from the agency's entitlement, not an extra cost.
 */
export function computePayout(input: PayoutInput): PayoutBreakdown {
  assertPaise('grossCommissionPaise', input.grossCommissionPaise);
  const warnings: string[] = [];

  let gst = 0;
  if (input.partnerGstRegistered) {
    if (!input.validGstInvoiceReceived) warnings.push('GST-registered agency: waiting for a valid tax invoice; GST not added');
    else if (input.gstOnCommissionRateBps === null) warnings.push('GST rate on commission is not configured');
    else gst = floorDiv(input.grossCommissionPaise * input.gstOnCommissionRateBps, 10000);
  }

  let tds = 0;
  if (input.tdsApplies) {
    if (input.tdsRateBps === null) warnings.push('TDS applies but no rate is configured — payout blocked until the CA sets it');
    else tds = floorDiv(input.grossCommissionPaise * input.tdsRateBps, 10000);
  }

  return {
    grossCommissionPaise: input.grossCommissionPaise,
    gstOnCommissionPaise: gst,
    tdsPaise: tds,
    netPayoutPaise: input.grossCommissionPaise + gst - tds,
    warnings,
  };
}

/** Target payout date: payoutDay of the month after the commission month (IST). */
export function targetPayoutDate(commissionMonthKey: string, payoutDayOfMonth: number): string {
  const [y, m] = commissionMonthKey.split('-').map(Number);
  const nextYear = m === 12 ? y + 1 : y;
  const nextMonth = m === 12 ? 1 : m + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(payoutDayOfMonth).padStart(2, '0')}`;
}
