/**
 * Margin per sale and net profit for the owner app (pure, no app imports).
 *
 * Margin of one sale =
 *   price − GST (only if your prices include GST) − payment gateway fee
 *   − NFC card + delivery (NFC plan only) − partner commission
 *   − sales staff commission (sales-team orders) − its share of Meta ad spend
 *   − refunds.
 *
 * Ad spend is shared only between sales that came from Meta. If ads ran but
 * no Meta sale happened in the period, that spend is shown as "ad spend with
 * no sale" and still comes off net profit. Net profit also subtracts fixed
 * monthly costs (spread per day) and the other expenses you type in.
 */

export interface FinanceSettings {
  gatewayFeePercent: number;
  pricesIncludeGst: boolean;
  gstPercent: number;
  nfcCardCostInr: number;
  nfcShippingCostInr: number;
  monthlyFixedCostInr: number;
  salesCommissionPercent: number;
}

export const DEFAULT_FINANCE: FinanceSettings = {
  gatewayFeePercent: 2.36,
  pricesIncludeGst: false,
  gstPercent: 18,
  nfcCardCostInr: 150,
  nfcShippingCostInr: 80,
  monthlyFixedCostInr: 0,
  salesCommissionPercent: 0,
};

const num = (v: unknown, fallback: number, min = 0, max = 1_000_000) => {
  const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : fallback;
};

export function settingsFromRow(row: Record<string, unknown> | null | undefined): FinanceSettings {
  if (!row) return { ...DEFAULT_FINANCE };
  return {
    gatewayFeePercent: num(row.gateway_fee_percent, DEFAULT_FINANCE.gatewayFeePercent, 0, 20),
    pricesIncludeGst: row.prices_include_gst === true,
    gstPercent: num(row.gst_percent, DEFAULT_FINANCE.gstPercent, 0, 40),
    nfcCardCostInr: num(row.nfc_card_cost_inr, DEFAULT_FINANCE.nfcCardCostInr),
    nfcShippingCostInr: num(row.nfc_shipping_cost_inr, DEFAULT_FINANCE.nfcShippingCostInr),
    monthlyFixedCostInr: num(row.monthly_fixed_cost_inr, DEFAULT_FINANCE.monthlyFixedCostInr),
    salesCommissionPercent: num(row.sales_commission_percent, DEFAULT_FINANCE.salesCommissionPercent, 0, 100),
  };
}

/** Validates settings typed in the owner app. Returns DB column names. */
export function parseSettingsInput(body: Record<string, unknown>): { ok: true; row: Record<string, number | boolean> } | { ok: false; error: string } {
  const fields: Array<[string, string, number, number]> = [
    ['gatewayFeePercent', 'gateway_fee_percent', 0, 20],
    ['gstPercent', 'gst_percent', 0, 40],
    ['nfcCardCostInr', 'nfc_card_cost_inr', 0, 100_000],
    ['nfcShippingCostInr', 'nfc_shipping_cost_inr', 0, 100_000],
    ['monthlyFixedCostInr', 'monthly_fixed_cost_inr', 0, 10_000_000],
    ['salesCommissionPercent', 'sales_commission_percent', 0, 100],
  ];
  const row: Record<string, number | boolean> = {};
  for (const [key, column, min, max] of fields) {
    if (body[key] === undefined) continue;
    const n = Number(body[key]);
    if (!Number.isFinite(n) || n < min || n > max) return { ok: false, error: `Check the value for ${key.replace(/([A-Z])/g, ' $1').toLowerCase()}.` };
    row[column] = Math.round(n * 100) / 100;
  }
  if (body.pricesIncludeGst !== undefined) row.prices_include_gst = body.pricesIncludeGst === true;
  return { ok: true, row };
}

export interface SaleInput {
  id: string;
  amountInr: number;
  planSlug: string | null;
  /** 'cashfree' when paid online through the gateway; anything else has no gateway fee. */
  gateway: string | null;
  channel: string | null;
  partnerCommissionInr: number;
  refundedInr: number;
  /** True when the buyer's account came from Meta (ads or Facebook/Instagram). */
  fromMeta: boolean;
}

export interface SaleMargin {
  id: string;
  price: number;
  gst: number;
  gatewayFee: number;
  productCost: number;
  partnerCommission: number;
  salesCommission: number;
  adCost: number;
  refunds: number;
  margin: number;
  marginPercent: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function includesNfc(planSlug: string | null | undefined): boolean {
  return /nfc/i.test(planSlug || '');
}

export function saleMargin(sale: SaleInput, s: FinanceSettings, adCostShare = 0): SaleMargin {
  const price = Math.max(0, sale.amountInr);
  const gst = s.pricesIncludeGst ? price - price / (1 + s.gstPercent / 100) : 0;
  const gatewayFee = sale.gateway === 'cashfree' ? (price * s.gatewayFeePercent) / 100 : 0;
  const productCost = includesNfc(sale.planSlug) ? s.nfcCardCostInr + s.nfcShippingCostInr : 0;
  const salesCommission = sale.channel === 'sales' ? ((price - gst) * s.salesCommissionPercent) / 100 : 0;
  const refunds = Math.max(0, sale.refundedInr);
  const partnerCommission = Math.max(0, sale.partnerCommissionInr);
  const margin = price - gst - gatewayFee - productCost - partnerCommission - salesCommission - adCostShare - refunds;
  return {
    id: sale.id,
    price: r2(price),
    gst: r2(gst),
    gatewayFee: r2(gatewayFee),
    productCost: r2(productCost),
    partnerCommission: r2(partnerCommission),
    salesCommission: r2(salesCommission),
    adCost: r2(adCostShare),
    refunds: r2(refunds),
    margin: r2(margin),
    marginPercent: price > 0 ? Math.round((margin / price) * 1000) / 10 : 0,
  };
}

export interface ProfitSummary {
  sales: number;
  revenue: number;
  gst: number;
  gatewayFees: number;
  productCosts: number;
  partnerCommissions: number;
  salesCommissions: number;
  refunds: number;
  adSpend: number;
  adSpendWithoutSale: number;
  fixedCosts: number;
  otherExpenses: number;
  netProfit: number;
  /** Revenue from Meta sales ÷ ad spend (0 when no spend). */
  roas: number;
  /** Ad spend ÷ Meta sales (0 when no Meta sale). */
  costPerSale: number;
  avgMargin: number;
  perSale: SaleMargin[];
}

export function summarizeProfit(input: {
  sales: SaleInput[];
  settings: FinanceSettings;
  adSpend: number;
  otherExpenses: number;
  days: number;
}): ProfitSummary {
  const { sales, settings, days } = input;
  const adSpend = Math.max(0, input.adSpend);
  const metaSales = sales.filter((sale) => sale.fromMeta);
  const share = metaSales.length ? adSpend / metaSales.length : 0;
  const perSale = sales.map((sale) => saleMargin(sale, settings, sale.fromMeta ? share : 0));
  const sum = (pick: (m: SaleMargin) => number) => r2(perSale.reduce((t, m) => t + pick(m), 0));

  const adSpendWithoutSale = metaSales.length ? 0 : adSpend;
  const fixedCosts = r2((settings.monthlyFixedCostInr * 12 * Math.max(1, days)) / 365);
  const otherExpenses = r2(Math.max(0, input.otherExpenses));
  const margins = sum((m) => m.margin);
  const metaRevenue = metaSales.reduce((t, sale) => t + Math.max(0, sale.amountInr), 0);

  return {
    sales: sales.length,
    revenue: sum((m) => m.price),
    gst: sum((m) => m.gst),
    gatewayFees: sum((m) => m.gatewayFee),
    productCosts: sum((m) => m.productCost),
    partnerCommissions: sum((m) => m.partnerCommission),
    salesCommissions: sum((m) => m.salesCommission),
    refunds: sum((m) => m.refunds),
    adSpend: r2(adSpend),
    adSpendWithoutSale: r2(adSpendWithoutSale),
    fixedCosts,
    otherExpenses,
    netProfit: r2(margins - adSpendWithoutSale - fixedCosts - otherExpenses),
    roas: adSpend > 0 ? Math.round((metaRevenue / adSpend) * 100) / 100 : 0,
    costPerSale: metaSales.length ? r2(adSpend / metaSales.length) : 0,
    avgMargin: perSale.length ? r2(margins / perSale.length) : 0,
    perSale,
  };
}

export type RangeKey = 'today' | 'yesterday' | '7d' | '30d' | '90d' | '365d';

/**
 * Start (inclusive) and end (exclusive) of a range in India time (UTC+5:30),
 * plus the number of days and the matching previous period for comparisons.
 */
export function rangeBounds(key: string, now = new Date()): { key: RangeKey; from: Date; to: Date; days: number; prevFrom: Date; prevTo: Date } {
  const IST = 330 * 60_000;
  const local = new Date(now.getTime() + IST);
  const startOfToday = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - IST);
  const day = 86_400_000;
  const k: RangeKey = (['today', 'yesterday', '7d', '30d', '90d', '365d'] as const).includes(key as RangeKey) ? (key as RangeKey) : '30d';
  let from: Date;
  let to: Date;
  if (k === 'today') { from = startOfToday; to = new Date(startOfToday.getTime() + day); }
  else if (k === 'yesterday') { from = new Date(startOfToday.getTime() - day); to = startOfToday; }
  else {
    const days = Number(k.replace('d', ''));
    to = new Date(startOfToday.getTime() + day);
    from = new Date(to.getTime() - days * day);
  }
  const days = Math.round((to.getTime() - from.getTime()) / day);
  return { key: k, from, to, days, prevFrom: new Date(from.getTime() - days * day), prevTo: from };
}

/** "YYYY-MM-DD" of a moment in India time. */
export function istDay(value: string | Date): string {
  const t = typeof value === 'string' ? Date.parse(value) : value.getTime();
  return new Date(t + 330 * 60_000).toISOString().slice(0, 10);
}

/** Every IST day from `from` up to (not including) `to`. */
export function daysBetween(from: Date, to: Date): string[] {
  const out: string[] = [];
  for (let t = from.getTime(); t < to.getTime(); t += 86_400_000) out.push(istDay(new Date(t)));
  return out;
}

/** Percentage change, rounded; null when the previous value is 0. */
export function change(current: number, previous: number): number | null {
  if (!previous) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}
