import assert from 'node:assert/strict';
import {
  assignMonthlyCommission,
  commissionableRevenuePaise,
  commissionHoldReleaseAt,
  commissionMonth,
  computeCheckoutAmounts,
  computePayout,
  evaluateTrancheEligibility,
  finalizeApprovalBatch,
  firstPurchaseAttribution,
  outstandingAdvancePaise,
  pickAttributionTouch,
  resolveSettingsVersion,
  reversalDeltaPaise,
  targetPayoutDate,
  tierForSequence,
  validateTiers,
  type CommissionTier,
  type EligibleSale,
  type ProgramConfig,
} from '../src/services/partnerProgram/rules.ts';

// Expected values below were computed independently (Python integer maths).

const TIERS: CommissionTier[] = [
  { fromSale: 1, toSale: 20, rateBps: 1000 },
  { fromSale: 21, toSale: 50, rateBps: 1200 },
  { fromSale: 51, toSale: null, rateBps: 1500 },
];

// --- tiers -----------------------------------------------------------------
assert.deepEqual(validateTiers(TIERS), []);
assert.ok(validateTiers([{ fromSale: 1, toSale: 20, rateBps: 1000 }, { fromSale: 22, toSale: null, rateBps: 1200 }]).length > 0, 'gap rejected');
assert.ok(validateTiers([{ fromSale: 1, toSale: 20, rateBps: 1000 }]).length > 0, 'last tier must be open');
assert.equal(tierForSequence(20, TIERS).rateBps, 1000);
assert.equal(tierForSequence(21, TIERS).rateBps, 1200);
assert.equal(tierForSequence(50, TIERS).rateBps, 1200);
assert.equal(tierForSequence(51, TIERS).rateBps, 1500);

// --- the user's 60-sale example: incremental, never retroactive -------------
const sixty: EligibleSale[] = Array.from({ length: 60 }, (_, i) => ({
  orderId: `o${String(i).padStart(3, '0')}`,
  capturedAt: new Date(Date.UTC(2026, 11, 2, 0, i)).toISOString(), // Dec 2026
  commissionablePaise: 259900,
}));
const lines = assignMonthlyCommission(sixty, TIERS);
const sumWhere = (pred: (n: number) => boolean) => lines.filter((l) => pred(l.sequence)).reduce((s, l) => s + l.commissionPaise, 0);
assert.equal(sumWhere((n) => n <= 20), 519800, 'first 20 at 10%');
assert.equal(sumWhere((n) => n > 20 && n <= 50), 935640, 'next 30 at 12%');
assert.equal(sumWhere((n) => n > 50), 389850, 'last 10 at 15%');
assert.equal(lines[0].rateBps, 1000, 'sale 1 stays 10% even though month reached tier 3');

// --- calendar month reset in IST (capture date) ----------------------------
// 2026-12-31 19:00 UTC is 2027-01-01 00:30 IST -> January bucket.
assert.equal(commissionMonth('2026-12-31T19:00:00Z'), '2027-01');
assert.equal(commissionMonth('2026-12-31T18:00:00Z'), '2026-12');
const acrossMonths = assignMonthlyCommission([
  { orderId: 'a', capturedAt: '2026-12-31T18:00:00Z', commissionablePaise: 100000 },
  { orderId: 'b', capturedAt: '2026-12-31T19:00:00Z', commissionablePaise: 100000 },
], TIERS);
assert.deepEqual(acrossMonths.map((l) => [l.month, l.sequence]), [['2026-12', 1], ['2027-01', 1]], 'count resets each month');

// --- pricing / GST / commissionable revenue --------------------------------
const softwareNoGst = computeCheckoutAmounts({ softwareComponentPaise: 259900, nfcComponentPaise: 0, gstMode: 'none', gstRateBps: 0 });
assert.equal(softwareNoGst.chargedPaise, 259900);
assert.equal(softwareNoGst.softwareNetPaise, 259900);

const nfcInclusive = computeCheckoutAmounts({ softwareComponentPaise: 259900, nfcComponentPaise: 40000, gstMode: 'inclusive', gstRateBps: 1800 });
assert.equal(nfcInclusive.chargedPaise, 299900, 'inclusive: customer pays list');
assert.equal(nfcInclusive.taxableValuePaise, 254152);
assert.equal(nfcInclusive.gstPaise, 45748);
assert.equal(nfcInclusive.softwareNetPaise, 220253, 'software share excl GST');
assert.equal(nfcInclusive.nfcNetPaise, 33899, 'NFC share is excluded from commission');

const softwareExclusive = computeCheckoutAmounts({ softwareComponentPaise: 259900, nfcComponentPaise: 0, gstMode: 'exclusive', gstRateBps: 1800 });
assert.equal(softwareExclusive.gstPaise, 46782);
assert.equal(softwareExclusive.chargedPaise, 259900 + 46782);
assert.equal(softwareExclusive.softwareNetPaise, 259900, 'exclusive: commission on pre-tax software');

const nfcNoGst = computeCheckoutAmounts({ softwareComponentPaise: 259900, nfcComponentPaise: 40000, gstMode: 'none', gstRateBps: 0 });
assert.equal(commissionableRevenuePaise({ chargedPaise: 299900, gstPaise: 0, softwareNetPaise: nfcNoGst.softwareNetPaise }), 259900, 'NFC ₹400 excluded');

assert.equal(commissionableRevenuePaise({ chargedPaise: 299900, gstPaise: 45748, softwareNetPaise: 220253, refundedPaise: 149950 }), 110126, 'partial refund pro-rata');
assert.equal(commissionableRevenuePaise({ chargedPaise: 299900, gstPaise: 0, softwareNetPaise: 259900, refundedPaise: 299900 }), 0, 'full refund -> 0');

const discounted = computeCheckoutAmounts({ softwareComponentPaise: 259900, nfcComponentPaise: 0, gstMode: 'none', gstRateBps: 0 }, 10000);
assert.equal(discounted.softwareNetPaise, 249900, 'discount reduces commissionable revenue');

// --- hold -------------------------------------------------------------------
assert.equal(commissionHoldReleaseAt('2026-12-01T10:00:00Z', 14).toISOString(), '2026-12-15T10:00:00.000Z');
assert.equal(commissionHoldReleaseAt('2026-12-01T10:00:00Z', 14, 30).toISOString(), '2026-12-31T10:00:00.000Z', 'longer refund period wins');

// --- attribution -------------------------------------------------------------
const touches = [
  { id: 't-old', partnerId: 'A', clickedAt: '2026-10-01T00:00:00Z', partnerActive: true },
  { id: 't-a', partnerId: 'A', clickedAt: '2026-11-20T00:00:00Z', partnerActive: true },
  { id: 't-b', partnerId: 'B', clickedAt: '2026-11-25T00:00:00Z', partnerActive: true },
  { id: 't-after', partnerId: 'C', clickedAt: '2026-12-05T00:00:00Z', partnerActive: true },
  { id: 't-suspended', partnerId: 'D', clickedAt: '2026-11-28T00:00:00Z', partnerActive: false },
];
assert.equal(pickAttributionTouch(touches, '2026-12-01T00:00:00Z', 30)?.id, 't-b', 'last eligible click before signup wins; inactive partner skipped; later click ignored');
assert.equal(pickAttributionTouch(touches.slice(0, 1), '2026-12-01T00:00:00Z', 30), null, 'click older than 30 days');
assert.equal(pickAttributionTouch([], '2026-12-01T00:00:00Z', 30), null, 'direct traffic');

const reg = '2026-12-01T00:00:00Z';
assert.deepEqual(firstPurchaseAttribution({ registeredAt: reg, paidAt: '2026-12-30T00:00:00Z', windowDays: 30, isFirstPurchase: true }), { eligible: true });
assert.deepEqual(firstPurchaseAttribution({ registeredAt: reg, paidAt: '2027-01-05T00:00:00Z', windowDays: 30, isFirstPurchase: true }), { eligible: false, reason: 'purchase_window_expired' });
assert.deepEqual(firstPurchaseAttribution({ registeredAt: reg, paidAt: '2027-01-05T00:00:00Z', windowDays: 30, isFirstPurchase: true, adminExceptionApproved: true }), { eligible: true });
assert.deepEqual(firstPurchaseAttribution({ registeredAt: reg, paidAt: '2026-12-10T00:00:00Z', windowDays: 30, isFirstPurchase: false }), { eligible: false, reason: 'not_first_purchase' });

// --- ad fund -----------------------------------------------------------------
assert.equal(outstandingAdvancePaise([
  { type: 'disbursement', amountPaise: 100000 },
  { type: 'approved_spend', amountPaise: 85000 },
  { type: 'unused_returned', amountPaise: 5000 },
]), 10000);
const baseTranche = {
  partnerStatus: 'active', fundingStatus: 'active', verifiedSalesSinceLastTranche: 1,
  outstandingAdvancePaise: 10000, nextTranchePaise: 100000, maxOutstandingPaise: 200000,
  approvedSpendPaise: 85000, verifiedSalesTotal: 1, maxAllowedCpaPaise: 100000, openRefundsOrChargebacks: 0,
};
assert.equal(evaluateTrancheEligibility(baseTranche).eligibleForReview, true);
assert.equal(evaluateTrancheEligibility(baseTranche).cpaPaise, 85000);
assert.equal(evaluateTrancheEligibility({ ...baseTranche, verifiedSalesSinceLastTranche: 0 }).eligibleForReview, false, 'needs a new sale');
assert.equal(evaluateTrancheEligibility({ ...baseTranche, outstandingAdvancePaise: 150000 }).eligibleForReview, false, 'outstanding cap');
assert.equal(evaluateTrancheEligibility({ ...baseTranche, maxAllowedCpaPaise: 50000 }).eligibleForReview, false, 'CPA ceiling');
assert.equal(evaluateTrancheEligibility({ ...baseTranche, fundingStatus: 'paused' }).eligibleForReview, false, 'paused funding');

// --- payout / tax (rates are examples only, not legal advice) ---------------
const noTax = computePayout({ grossCommissionPaise: 519800, partnerGstRegistered: false, validGstInvoiceReceived: false, gstOnCommissionRateBps: null, tdsApplies: false, tdsRateBps: null });
assert.equal(noTax.netPayoutPaise, 519800);
const withTax = computePayout({ grossCommissionPaise: 100000, partnerGstRegistered: true, validGstInvoiceReceived: true, gstOnCommissionRateBps: 1800, tdsApplies: true, tdsRateBps: 200 });
assert.deepEqual([withTax.gstOnCommissionPaise, withTax.tdsPaise, withTax.netPayoutPaise], [18000, 2000, 116000], 'TDS on gross excl. GST');
const missingRate = computePayout({ grossCommissionPaise: 100000, partnerGstRegistered: false, validGstInvoiceReceived: false, gstOnCommissionRateBps: null, tdsApplies: true, tdsRateBps: null });
assert.ok(missingRate.warnings.some((w) => w.includes('TDS')), 'unset TDS rate is flagged, never guessed');
const noInvoice = computePayout({ grossCommissionPaise: 100000, partnerGstRegistered: true, validGstInvoiceReceived: false, gstOnCommissionRateBps: 1800, tdsApplies: false, tdsRateBps: null });
assert.equal(noInvoice.gstOnCommissionPaise, 0, 'no invoice -> no GST added');

assert.equal(targetPayoutDate('2026-12', 15), '2027-01-15');
assert.equal(targetPayoutDate('2027-01', 15), '2027-02-15');

// --- settings versions -------------------------------------------------------
const cfg = {} as ProgramConfig;
const versions = [
  { id: 'v1', effectiveFrom: '2026-12-01T00:00:00+05:30', config: cfg },
  { id: 'v2', effectiveFrom: '2027-02-01T00:00:00+05:30', config: cfg },
];
assert.equal(resolveSettingsVersion(versions, '2027-01-15T00:00:00Z').id, 'v1');
assert.equal(resolveSettingsVersion(versions, '2027-02-02T00:00:00Z').id, 'v2');
assert.throws(() => resolveSettingsVersion(versions, '2026-11-01T00:00:00Z'));

console.log('partner program rules: ok');

// --- approval batches (continued numbering, no re-rating) ---------------------
{
  const batch = Array.from({ length: 5 }, (_, i) => ({ id: `b${i}`, capturedAt: new Date(Date.UTC(2026, 11, 20, 0, 5 - i)).toISOString(), commissionablePaise: 259900 }));
  const out = finalizeApprovalBatch(18, batch, TIERS);
  assert.deepEqual(out.map((o) => o.sequence), [19, 20, 21, 22, 23], 'continues after 18 approved');
  assert.deepEqual(out.map((o) => o.rateBps), [1000, 1000, 1200, 1200, 1200]);
  assert.equal(out[0].id, 'b4', 'earliest capture first');
  assert.equal(out[2].amountPaise, 31188);
  assert.deepEqual(finalizeApprovalBatch(0, [], TIERS), []);
}

// --- reversal after approval --------------------------------------------------
// Approved at 10% on 259900 = 25990. Full refund -> reverse 25990.
assert.equal(reversalDeltaPaise({ newCommissionablePaise: 0, rateBps: 1000, accrualAmountPaise: 25990, alreadyReversedPaise: 0 }), -25990);
// Half refund -> commissionable 129950 -> entitled 12995 -> reverse 12995.
assert.equal(reversalDeltaPaise({ newCommissionablePaise: 129950, rateBps: 1000, accrualAmountPaise: 25990, alreadyReversedPaise: 0 }), -12995);
// Second refund of the rest, after the first reversal -> reverse remaining 12995.
assert.equal(reversalDeltaPaise({ newCommissionablePaise: 0, rateBps: 1000, accrualAmountPaise: 25990, alreadyReversedPaise: -12995 }), -12995);
// Replay of the same state -> nothing more to reverse (no double reversal).
assert.equal(reversalDeltaPaise({ newCommissionablePaise: 0, rateBps: 1000, accrualAmountPaise: 25990, alreadyReversedPaise: -25990 }), 0);

console.log('partner ledger maths: ok');
