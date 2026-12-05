import assert from 'node:assert/strict';
import { classifySource, deviceFromUserAgent, formatWhatsApp, hasCampaignParams, normalizeWhatsApp, readVisitParams, referrerHost } from '../src/services/marketingSource';
import { DEFAULT_FINANCE, parseSettingsInput, rangeBounds, saleMargin, settingsFromRow, summarizeProfit, change, daysBetween, type SaleInput } from '../src/services/ownerFinance';
import { answerFromKnowledge, findPhoneInMessage, normalizeText } from '../src/services/chatbot';
import { CHAT_KNOWLEDGE } from '../src/data/chatKnowledge';

// ── Traffic source ───────────────────────────────────────────────
const q = (s: string) => readVisitParams(new URLSearchParams(s));
assert.equal(classifySource(q('utm_source=facebook&utm_medium=paid&utm_campaign=Diwali'), null), 'meta_ads');
assert.equal(classifySource(q('utm_source=ig&utm_medium=cpc'), null), 'meta_ads');
assert.equal(classifySource(q('utm_source=facebook&campaign_id=123'), null), 'meta_ads', 'ad ids mean paid');
assert.equal(classifySource(q('ad_id=555&fbclid=abc'), null), 'meta_ads');
assert.equal(classifySource(q('fbclid=abc'), null), 'meta', 'fbclid alone = post or untagged ad');
assert.equal(classifySource(q('utm_source=facebook'), null), 'meta', 'organic facebook');
assert.equal(classifySource(q(''), 'l.facebook.com'), 'meta');
assert.equal(classifySource(q(''), 'instagram.com'), 'meta');
assert.equal(classifySource(q('gclid=x'), null), 'google_ads');
assert.equal(classifySource(q(''), 'google.co.in'), 'google');
assert.equal(classifySource(q('utm_source=whatsapp'), null), 'whatsapp');
assert.equal(classifySource(q('partner=PX001'), null), 'partner');
assert.equal(classifySource(q('utm_source=newsletter'), null), 'other');
assert.equal(classifySource(q(''), 'example.com'), 'other');
assert.equal(classifySource(q(''), null), 'direct');
assert.equal(hasCampaignParams(q('a=1')), false);
assert.equal(hasCampaignParams(q('fbclid=1')), true);
assert.equal(referrerHost('https://www.Google.com/search?q=x'), 'google.com');
assert.equal(referrerHost('https://funnel.pixoraautomations.com/about', 'funnel.pixoraautomations.com'), null, 'same site');
assert.equal(referrerHost('not a url'), null);
assert.equal(readVisitParams({ utm_source: 'x'.repeat(400) }).utmSource?.length, 150, 'clipped');
assert.equal(deviceFromUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari'), 'mobile');
assert.equal(deviceFromUserAgent('Mozilla/5.0 (iPad; CPU OS 17_0)'), 'tablet');
assert.equal(deviceFromUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'desktop');

// ── WhatsApp numbers ─────────────────────────────────────────────
assert.equal(normalizeWhatsApp('98765 43210'), '919876543210');
assert.equal(normalizeWhatsApp('+91 98765-43210'), '919876543210');
assert.equal(normalizeWhatsApp('09876543210'), '919876543210');
assert.equal(normalizeWhatsApp('919876543210'), '919876543210');
assert.equal(normalizeWhatsApp('12345 67890'), null, 'Indian mobiles start 6-9');
assert.equal(normalizeWhatsApp('+44 7700 900123'), '447700900123', 'other country with +');
assert.equal(normalizeWhatsApp('call me'), null);
assert.equal(normalizeWhatsApp(''), null);
assert.equal(formatWhatsApp('919876543210'), '+91 98765 43210');

// ── Margin per sale ──────────────────────────────────────────────
const s = { ...DEFAULT_FINANCE };
const web: SaleInput = { id: 'a', amountInr: 2599, planSlug: 'lifetime_software', gateway: 'cashfree', channel: 'self_serve', partnerCommissionInr: 0, refundedInr: 0, fromMeta: true };
const m1 = saleMargin(web, s, 400);
assert.equal(m1.gatewayFee, 61.34, '2.36% of 2599');
assert.equal(m1.productCost, 0);
assert.equal(m1.adCost, 400);
assert.equal(m1.margin, 2599 - 61.34 - 400);
const nfc = saleMargin({ ...web, planSlug: 'lifetime_software_nfc', amountInr: 2999, gateway: null, channel: 'sales' }, { ...s, salesCommissionPercent: 10 }, 0);
assert.equal(nfc.gatewayFee, 0, 'bank/UPI approval has no gateway fee');
assert.equal(nfc.productCost, 230, 'card 150 + delivery 80');
assert.equal(nfc.salesCommission, 299.9);
assert.equal(nfc.margin, 2999 - 230 - 299.9);
const gst = saleMargin(web, { ...s, pricesIncludeGst: true }, 0);
assert.equal(gst.gst, 396.46, '18% GST inside 2599');
const partner = saleMargin({ ...web, partnerCommissionInr: 259.9, refundedInr: 0 }, s, 0);
assert.equal(partner.partnerCommission, 259.9);

// ── Net profit ───────────────────────────────────────────────────
const sum = summarizeProfit({
  sales: [web, { ...web, id: 'b', fromMeta: false, gateway: null }],
  settings: { ...s, monthlyFixedCostInr: 365 },
  adSpend: 800,
  otherExpenses: 100,
  days: 30,
});
assert.equal(sum.sales, 2);
assert.equal(sum.revenue, 5198);
assert.equal(sum.costPerSale, 800, 'all spend on the one Meta sale');
assert.equal(sum.roas, 3.25, '2599 / 800');
assert.equal(sum.fixedCosts, 360, '365/month × 12 × 30 / 365');
assert.equal(sum.netProfit, Math.round((5198 - 61.34 - 800 - 360 - 100) * 100) / 100);
const noSale = summarizeProfit({ sales: [], settings: s, adSpend: 500, otherExpenses: 0, days: 7 });
assert.equal(noSale.adSpendWithoutSale, 500);
assert.equal(noSale.netProfit, -500, 'ads with no sale are a loss');
assert.equal(settingsFromRow({ gateway_fee_percent: '1.9', prices_include_gst: true }).gatewayFeePercent, 1.9);
assert.equal(settingsFromRow({ gateway_fee_percent: 'x' }).gatewayFeePercent, DEFAULT_FINANCE.gatewayFeePercent);
const parsed = parseSettingsInput({ gatewayFeePercent: 2, nfcCardCostInr: 120, pricesIncludeGst: true });
assert.ok(parsed.ok && parsed.row.gateway_fee_percent === 2 && parsed.row.prices_include_gst === true);
assert.equal(parseSettingsInput({ gatewayFeePercent: 99 }).ok, false);
assert.equal(change(150, 100), 50);
assert.equal(change(10, 0), null);

// ── Date ranges (India time) ─────────────────────────────────────
const now = new Date('2026-12-05T20:00:00Z'); // 6 Dec 01:30 IST
const today = rangeBounds('today', now);
assert.equal(today.from.toISOString(), '2026-12-05T18:30:00.000Z', 'IST midnight');
assert.equal(today.days, 1);
const d7 = rangeBounds('7d', now);
assert.equal(d7.days, 7);
assert.equal(daysBetween(d7.from, d7.to).length, 7);
assert.equal(daysBetween(d7.from, d7.to)[6], '2026-12-06');
assert.equal(rangeBounds('nonsense', now).key, '30d');

// ── Chatbot ──────────────────────────────────────────────────────
const ids = new Set(CHAT_KNOWLEDGE.map((e) => e.id));
assert.equal(ids.size, CHAT_KNOWLEDGE.length, 'unique ids');
for (const e of CHAT_KNOWLEDGE) for (const n of e.next || []) assert.ok(ids.has(n), `next ${n} exists`);
const expect = (msg: string, id: string) => assert.equal(answerFromKnowledge(msg).entryId, id, `"${msg}" → ${id}`);
expect('How much does it cost?', 'price');
expect('kitne ka hai', 'price');
expect('price kya hai bhai', 'price');
expect('whats the pricing', 'price');
expect('is there any monthly fee', 'monthly');
expect('how does it work', 'how');
expect('kaise kaam karta hai', 'how');
expect('can i try for free', 'free');
expect('where do i find my google maps link', 'mapslink');
expect('what is nfc card', 'nfc');
expect('delivery kab tak aayega', 'delivery');
expect('do you post fake reviews', 'posting');
expect('refund milega?', 'refund');
expect('can I pay with upi', 'payment');
expect('i have 3 branches', 'multiple');
expect('is there an android app', 'app');
expect('I forgot my password', 'login');
expect('I want to become a partner and earn commission', 'partner');
expect('restaurent', 'types');
expect('who is the founder', 'who');
assert.equal(answerFromKnowledge('hello').kind, 'greeting');
assert.equal(answerFromKnowledge('thanks!').kind, 'thanks');
assert.equal(answerFromKnowledge('what is the weather in paris tomorrow').kind, 'fallback');
assert.ok(answerFromKnowledge('price').answer.includes('₹2,599'));
assert.equal(findPhoneInMessage('my number is 98765 43210'), '919876543210');
assert.equal(findPhoneInMessage('+91-98765-43210 call me'), '919876543210');
assert.equal(findPhoneInMessage('price for 2599 please'), null);
assert.equal(normalizeText('Price?? ₹2,599!'), 'price rupees 2 599');

console.log('owner growth tests passed');
