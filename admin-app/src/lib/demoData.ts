/**
 * Sample data for the web preview only (EXPO_PUBLIC_DEMO=1). Never used in
 * the phone build, which always reads your real numbers.
 */
import type { ChatDetail, ChatsResponse, CustomersResponse, FinanceResponse, MetaConnection, RecoverResponse, SalesResponse, Summary, TrafficResponse } from '@/lib/types';

const DAY = 86_400_000;
const iso = (msAgo: number) => new Date(Date.now() - msAgo).toISOString();
const wait = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), 250));

const RANGE_DAYS: Record<string, number> = { today: 1, yesterday: 1, '7d': 7, '30d': 30, '90d': 90, '365d': 365 };

function seeded(i: number) {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

const settings = { gatewayFeePercent: 2.36, pricesIncludeGst: false, gstPercent: 18, nfcCardCostInr: 150, nfcShippingCostInr: 80, monthlyFixedCostInr: 1200, salesCommissionPercent: 0 };

const SALES = [
  { business: 'Spice Route Kitchen', city: 'Jaipur', plan: 'Software + NFC', price: 2999, nfc: true, online: true, source: 'meta_ads', label: 'Meta ads', h: 3 },
  { business: 'Glow Unisex Salon', city: 'Indore', plan: 'Software', price: 2599, nfc: false, online: true, source: 'meta_ads', label: 'Meta ads', h: 9 },
  { business: 'Dr. Mehta Dental Care', city: 'Ahmedabad', plan: 'Software', price: 2599, nfc: false, online: true, source: 'google', label: 'Google search', h: 26 },
  { business: 'FitZone Gym', city: 'Pune', plan: 'Software + NFC', price: 2999, nfc: true, online: true, source: 'meta_ads', label: 'Meta ads', h: 40 },
  { business: 'Urban Threads', city: 'Jaipur', plan: 'Software', price: 2599, nfc: false, online: false, source: 'sales_team', label: 'Sales team', h: 55 },
  { business: 'Café Mocha Bay', city: 'Udaipur', plan: 'Software', price: 2599, nfc: false, online: true, source: 'meta', label: 'Facebook & Instagram', h: 80 },
  { business: 'Kiran Mobile Repair', city: 'Kota', plan: 'Software', price: 2599, nfc: false, online: true, source: 'meta_ads', label: 'Meta ads', h: 110 },
  { business: 'Sharma Sweets', city: 'Jodhpur', plan: 'Software + NFC', price: 2999, nfc: true, online: true, source: 'direct', label: 'Direct', h: 150 },
];

function salesFor(days: number) {
  const within = SALES.filter((s) => s.h < days * 24 + (days === 1 ? 0 : 24));
  const list = days >= 30 ? [...within, ...SALES.slice(0, Math.min(6, Math.floor(days / 15))).map((s, i) => ({ ...s, h: s.h + 200 + i * 60 }))] : within;
  const metaCount = list.filter((s) => s.source.startsWith('meta')).length;
  const adSpend = Math.round(days * 410);
  const share = metaCount ? adSpend / metaCount : 0;
  return {
    adSpend,
    list: list.map((s, i) => {
      const gatewayFee = s.online ? Math.round(s.price * 0.0236 * 100) / 100 : 0;
      const productCost = s.nfc ? 230 : 0;
      const adCost = s.source.startsWith('meta') ? Math.round(share) : 0;
      const salesCommission = s.source === 'sales_team' ? Math.round(s.price * 0.15) : 0;
      const margin = s.price - gatewayFee - productCost - adCost - salesCommission;
      return {
        id: `demo-${i}`, orderNo: `PX-${2400 + i}`, business: s.business, city: s.city, plan: s.plan,
        channel: s.source === 'sales_team' ? 'Sales team' : 'Website', paidOnline: s.online, source: s.source, sourceLabel: s.label,
        paidAt: iso(s.h * 3_600_000), price: s.price, gst: 0, gatewayFee, productCost, partnerCommission: 0, salesCommission,
        adCost, refunds: 0, margin, marginPercent: Math.round((margin / s.price) * 1000) / 10,
      };
    }),
  };
}

function summary(range: string): Summary {
  const days = RANGE_DAYS[range] || 30;
  const { list, adSpend } = salesFor(days);
  const revenue = list.reduce((t, s) => t + s.price, 0);
  const margins = list.reduce((t, s) => t + s.margin, 0);
  const fixed = Math.round((1200 * 12 * days) / 365);
  const metaSales = list.filter((s) => s.source.startsWith('meta'));
  const series = Array.from({ length: Math.min(days, 90) }, (_, i) => {
    const n = Math.min(days, 90) - 1 - i;
    const day = new Date(Date.now() - n * DAY).toISOString().slice(0, 10);
    const visits = Math.round(60 + seeded(i) * 90 + i * 0.8);
    const sale = list.filter((s) => Math.floor((Date.now() - Date.parse(s.paidAt)) / DAY) === n);
    return { day, revenue: sale.reduce((t, s) => t + s.price, 0), sales: sale.length, adSpend: Math.round(330 + seeded(i + 7) * 160), visits, metaVisits: Math.round(visits * 0.62), previews: Math.round(seeded(i + 3) * 4) };
  });
  const visits = series.reduce((t, s) => t + s.visits, 0) || 140;
  const metaVisits = series.reduce((t, s) => t + s.metaVisits, 0) || 88;
  const previews = Math.max(3, Math.round(days * 2.6));
  return {
    range: { key: range as Summary['range']['key'], from: iso(days * DAY), to: iso(0), days },
    meta: { adsConnected: true, pixelConnected: true, conversionsApi: false, lastSync: iso(42 * 60_000), syncError: null },
    money: {
      revenue, netProfit: Math.round(margins - fixed - (days >= 30 ? 1500 : 0) - (metaSales.length ? 0 : adSpend)), adSpend, roas: adSpend ? Math.round((metaSales.reduce((t, s) => t + s.price, 0) / adSpend) * 100) / 100 : 0,
      costPerSale: metaSales.length ? Math.round(adSpend / metaSales.length) : 0, avgMargin: list.length ? Math.round(margins / list.length) : 0,
      sales: list.length, revenueChange: 18, profitChange: 24, salesChange: 14, adSpendChange: 6,
    },
    funnel: {
      adClicks: Math.round(metaVisits * 1.35), impressions: Math.round(metaVisits * 48), metaVisits, metaAdVisits: Math.round(metaVisits * 0.86),
      visits, visitors: Math.round(visits * 0.82), signups: Math.round(previews * 1.4), signupsMeta: Math.round(previews * 0.9),
      previews, previewsMeta: Math.round(previews * 0.64), checkouts: Math.max(list.length + 2, Math.round(previews * 0.3)), sales: list.length, salesMeta: metaSales.length,
    },
    sources: [
      { source: 'meta_ads', visits: Math.round(metaVisits * 0.86), signups: Math.round(previews * 0.8), previews: Math.round(previews * 0.55), sales: list.filter((s) => s.source === 'meta_ads').length, revenue: 0 },
      { source: 'direct', visits: Math.round(visits * 0.2), signups: 4, previews: Math.round(previews * 0.18), sales: 1, revenue: 0 },
      { source: 'google', visits: Math.round(visits * 0.1), signups: 2, previews: Math.round(previews * 0.12), sales: 1, revenue: 0 },
      { source: 'meta', visits: Math.round(metaVisits * 0.14), signups: 1, previews: Math.round(previews * 0.09), sales: list.filter((s) => s.source === 'meta').length, revenue: 0 },
      { source: 'whatsapp', visits: Math.round(visits * 0.04), signups: 1, previews: 1, sales: 0, revenue: 0 },
    ],
    series,
    todo: { recoverNew: 7, checkoutsAbandoned: 2, chatsNeedReply: 3, bankApprovals: 1, openTickets: 0 },
    latestSales: list.slice(0, 5).map((s) => ({ id: s.id, business: s.business, city: s.city, amount: s.price, margin: s.margin, paidAt: s.paidAt, source: s.source, plan: s.plan })),
  };
}

function sales(range: string): SalesResponse {
  const days = RANGE_DAYS[range] || 30;
  const { list, adSpend } = salesFor(days);
  const sum = (k: keyof (typeof list)[number]) => list.reduce((t, s) => t + Number(s[k] || 0), 0);
  const fixed = Math.round((1200 * 12 * days) / 365);
  const metaSales = list.filter((s) => s.source.startsWith('meta'));
  return {
    range: { key: range as SalesResponse['range']['key'], days },
    settings,
    totals: {
      sales: list.length, revenue: sum('price'), gst: 0, gatewayFees: Math.round(sum('gatewayFee')), productCosts: sum('productCost'),
      partnerCommissions: 0, salesCommissions: sum('salesCommission'), refunds: 0, adSpend, adSpendWithoutSale: metaSales.length ? 0 : adSpend, fixedCosts: fixed,
      otherExpenses: days >= 30 ? 1500 : 0, netProfit: Math.round(sum('margin') - fixed - (days >= 30 ? 1500 : 0) - (metaSales.length ? 0 : adSpend)),
      roas: adSpend ? Math.round((metaSales.reduce((t, s) => t + s.price, 0) / adSpend) * 100) / 100 : 0,
      costPerSale: metaSales.length ? Math.round(adSpend / metaSales.length) : 0, avgMargin: list.length ? Math.round(sum('margin') / list.length) : 0,
    },
    sales: list,
  };
}

const RECOVER = [
  { name: 'Rohit', business: 'Rohit Electronics', city: 'Jaipur', category: 'Mobile & electronics store', wa: '919876500011', hot: true, amount: 2599, stage: 'new', src: 'meta_ads', label: 'Meta ads', h: 2 },
  { name: 'Priya', business: 'Priya Beauty Studio', city: 'Indore', category: 'Beauty salon', wa: '919876500022', hot: true, amount: 2999, stage: 'contacted', src: 'meta_ads', label: 'Meta ads', h: 20, contacted: 5, count: 1 },
  { name: 'Aman', business: 'Aman Fitness Club', city: 'Lucknow', category: 'Gym', wa: '919876500033', hot: false, amount: null, stage: 'new', src: 'meta_ads', label: 'Meta ads', h: 6 },
  { name: 'Neha', business: 'Bloom Florist', city: 'Bhopal', category: 'Florist', wa: '919876500044', hot: false, amount: null, stage: 'new', src: 'meta', label: 'Facebook & Instagram', h: 14 },
  { name: 'Vikram', business: 'Royal Paneer Dhaba', city: 'Ajmer', category: 'Restaurant', wa: '919876500055', hot: false, amount: null, stage: 'new', src: 'direct', label: 'Direct', h: 30 },
  { name: 'Website visitor', business: null, city: null, category: null, wa: '919876500066', hot: false, amount: null, stage: 'new', src: 'chatbot', label: 'Chatbot', h: 4 },
  { name: 'Sana', business: 'Sana Boutique', city: 'Surat', category: 'Clothing store', wa: null, hot: false, amount: null, stage: 'new', src: 'google', label: 'Google search', h: 52 },
  { name: 'Karan', business: 'Karan Auto Care', city: 'Kota', category: 'Car service', wa: '919876500088', hot: false, amount: null, stage: 'replied', src: 'meta_ads', label: 'Meta ads', h: 75, contacted: 30, count: 2 },
  { name: 'Meera', business: 'Meera Bakers', city: 'Jaipur', category: 'Bakery', wa: '919876500099', hot: false, amount: null, stage: 'won', src: 'meta_ads', label: 'Meta ads', h: 120, contacted: 100, count: 2 },
];

function recover(tab: string): RecoverResponse {
  const items = RECOVER.map((r, i) => ({
    key: `demo-${i}`, businessId: r.business ? `b${i}` : null, leadId: `l${i}`, name: r.name, business: r.business, city: r.city, category: r.category,
    whatsapp: r.wa, whatsappDisplay: r.wa ? `+91 ${r.wa.slice(2, 7)} ${r.wa.slice(7)}` : '', email: null, stage: r.stage, source: r.src, sourceLabel: r.label,
    hot: r.hot, checkoutAmount: r.amount, createdAt: iso(r.h * 3_600_000), lastContactedAt: r.contacted ? iso(r.contacted * 3_600_000) : null,
    contactCount: r.count || 0, note: null, previewUrl: r.business ? 'https://funnel.pixoraautomations.com/f/demo' : null,
    goLiveUrl: 'https://funnel.pixoraautomations.com/dashboard?golive=1',
  }));
  const open = items.filter((i) => i.stage !== 'won' && i.stage !== 'lost');
  const pick = tab === 'hot' ? open.filter((i) => i.hot) : tab === 'new' ? open.filter((i) => i.stage === 'new') : tab === 'contacted' ? open.filter((i) => i.stage === 'contacted' || i.stage === 'replied') : tab === 'won' ? items.filter((i) => i.stage === 'won') : open;
  return {
    counts: { all: open.length, hot: open.filter((i) => i.hot).length, new: open.filter((i) => i.stage === 'new').length, contacted: open.filter((i) => i.stage === 'contacted' || i.stage === 'replied').length, won: 1, withWhatsApp: open.filter((i) => i.whatsapp).length },
    items: pick,
  };
}

function customers(filter: string): CustomersResponse {
  const live = SALES.map((s, i) => ({
    id: `c${i}`, name: s.business, city: s.city, category: ['Restaurant', 'Beauty salon', 'Dental clinic', 'Gym', 'Clothing store', 'Café', 'Mobile repair', 'Sweet shop'][i],
    plan: 'Live', owner: null, email: null, whatsapp: `9198765${10000 + i}`, whatsappDisplay: `+91 98765 ${10000 + i}`, source: s.source, sourceLabel: s.label,
    paid: s.price, paidAt: iso(s.h * 3_600_000), createdAt: iso((s.h + 30) * 3_600_000), pageUrl: 'https://funnel.pixoraautomations.com/f/demo',
  }));
  const previews = RECOVER.filter((r) => r.business && r.stage !== 'won').map((r, i) => ({
    id: `p${i}`, name: r.business as string, city: r.city, category: r.category, plan: 'Preview', owner: r.name, email: null, whatsapp: r.wa,
    whatsappDisplay: r.wa ? `+91 ${r.wa.slice(2, 7)} ${r.wa.slice(7)}` : '', source: r.src, sourceLabel: r.label, paid: 0, paidAt: null,
    createdAt: iso(r.h * 3_600_000), pageUrl: 'https://funnel.pixoraautomations.com/f/demo',
  }));
  const all = [...previews, ...live].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return {
    counts: { all: all.length, live: live.length, preview: previews.length },
    customers: filter === 'live' ? live : filter === 'preview' ? previews : all,
  };
}

const traffic = (range: string): TrafficResponse => {
  const s = summary(range);
  return {
    meta: { ...s.meta, urlParameters: 'utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}&campaign_id={{campaign.id}}&adset_id={{adset.id}}&ad_id={{ad.id}}', adSpend: s.money.adSpend, linkClicks: s.funnel.adClicks, impressions: s.funnel.impressions },
    sources: [
      { source: 'meta_ads', label: 'Meta ads', visits: Math.round(s.funnel.metaVisits * 0.86), visitors: Math.round(s.funnel.metaVisits * 0.8) },
      { source: 'direct', label: 'Direct', visits: Math.round(s.funnel.visits * 0.2), visitors: Math.round(s.funnel.visits * 0.15) },
      { source: 'meta', label: 'Facebook & Instagram', visits: Math.round(s.funnel.metaVisits * 0.14), visitors: Math.round(s.funnel.metaVisits * 0.12) },
      { source: 'google', label: 'Google search', visits: Math.round(s.funnel.visits * 0.1), visitors: Math.round(s.funnel.visits * 0.09) },
      { source: 'whatsapp', label: 'WhatsApp', visits: Math.round(s.funnel.visits * 0.04), visitors: Math.round(s.funnel.visits * 0.03) },
    ],
    campaigns: [
      { name: 'Restaurants – Jaipur', source: 'meta_ads', visits: Math.round(s.funnel.metaVisits * 0.45), visitors: Math.round(s.funnel.metaVisits * 0.4), signups: 9, spend: Math.round(s.money.adSpend * 0.48), linkClicks: Math.round(s.funnel.adClicks * 0.46) },
      { name: 'Salons & clinics – India', source: 'meta_ads', visits: Math.round(s.funnel.metaVisits * 0.3), visitors: Math.round(s.funnel.metaVisits * 0.27), signups: 6, spend: Math.round(s.money.adSpend * 0.34), linkClicks: Math.round(s.funnel.adClicks * 0.32) },
      { name: 'Retargeting – preview owners', source: 'meta_ads', visits: Math.round(s.funnel.metaVisits * 0.11), visitors: Math.round(s.funnel.metaVisits * 0.08), signups: 3, spend: Math.round(s.money.adSpend * 0.18), linkClicks: Math.round(s.funnel.adClicks * 0.12) },
    ],
    metaCampaigns: [],
    devices: [{ label: 'mobile', visits: Math.round(s.funnel.visits * 0.86) }, { label: 'desktop', visits: Math.round(s.funnel.visits * 0.12) }, { label: 'tablet', visits: Math.round(s.funnel.visits * 0.02) }],
    pages: [{ label: '/', visits: Math.round(s.funnel.visits * 0.7) }, { label: '/onboarding', visits: Math.round(s.funnel.visits * 0.14) }, { label: '/partner-program', visits: Math.round(s.funnel.visits * 0.05) }, { label: '/about', visits: Math.round(s.funnel.visits * 0.04) }],
  };
};

const CHATS = [
  { q: 'kitne ka hai?', wa: null, need: false, h: 1, n: 6 },
  { q: 'Can I use it for my 3 branches?', wa: '919876500066', need: true, h: 4, n: 4 },
  { q: 'Do you give GST bill?', wa: null, need: true, h: 7, n: 2 },
  { q: 'How does the NFC card work?', wa: null, need: false, h: 22, n: 4 },
  { q: 'Is there a monthly fee?', wa: null, need: false, h: 30, n: 2 },
  { q: 'Can you set it up for me on call?', wa: '919876500077', need: true, h: 50, n: 4 },
];

const chats = (): ChatsResponse => ({
  stats: { lastWeek: 38, needReply: 3, withWhatsApp: 2 },
  conversations: CHATS.map((c, i) => ({ id: `chat-${i}`, page: i % 2 ? '/onboarding' : '/', startedAt: iso(c.h * 3_600_000), lastMessageAt: iso(c.h * 3_600_000 - 60_000), messages: c.n, whatsapp: c.wa, whatsappDisplay: c.wa ? `+91 ${c.wa.slice(2, 7)} ${c.wa.slice(7)}` : '', needsReply: c.need, firstQuestion: c.q })),
});

const chatDetail = (id: string): ChatDetail => {
  const c = CHATS[Number(id.split('-')[1]) || 0];
  return {
    conversation: { id, page: '/', started_at: iso(c.h * 3_600_000), whatsapp: c.wa, whatsappDisplay: c.wa ? `+91 ${c.wa.slice(2, 7)} ${c.wa.slice(7)}` : '', needs_reply: c.need },
    messages: [
      { role: 'user', content: c.q, answer_source: null, created_at: iso(c.h * 3_600_000) },
      { role: 'bot', content: 'Each branch needs its own page because each has its own Google listing. You can manage them from one account and switch between them in the dashboard. Each page goes live with its own one-time plan.', answer_source: 'kb', created_at: iso(c.h * 3_600_000 - 5000) },
      ...(c.wa ? [
        { role: 'user' as const, content: `My number is ${c.wa.slice(2)}`, answer_source: null, created_at: iso(c.h * 3_600_000 - 40_000) },
        { role: 'bot' as const, content: 'Thanks! Our team will WhatsApp you shortly. Meanwhile, you can make your free preview in about 2 minutes.', answer_source: 'kb', created_at: iso(c.h * 3_600_000 - 45_000) },
      ] : []),
    ],
  };
};

const finance = (): FinanceResponse => ({
  settings,
  expenses: [
    { id: 'e1', day: new Date(Date.now() - 3 * DAY).toISOString().slice(0, 10), category: 'nfc_stock', amount: 1500, note: '20 blank NFC cards' },
    { id: 'e2', day: new Date(Date.now() - 12 * DAY).toISOString().slice(0, 10), category: 'tools', amount: 799, note: 'Canva Pro' },
  ],
  manualAdSpend: [],
  meta: { adsConnected: true, pixelConnected: true, conversionsApi: false, lastSync: iso(42 * 60_000) },
});

const META_PARAMS = 'utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}&campaign_id={{campaign.id}}&adset_id={{adset.id}}&ad_id={{ad.id}}';

const metaConnection = (): MetaConnection => ({
  connected: true, tokenSaved: true, source: 'app', userName: 'Pixora Ads (system user)', tokenHint: '…x9Qa',
  adAccount: { id: '1234567890', name: 'Pixora Ads', currency: 'INR' }, pixel: { id: '987654321012345', name: 'Pixora Funnel Pixel' },
  conversionsApi: false, connectedAt: iso(3 * DAY), lastSync: iso(42 * 60_000), urlParameters: META_PARAMS,
  accounts: [{ id: '1234567890', name: 'Pixora Ads', currency: 'INR', active: true }],
  pixels: [{ id: '987654321012345', name: 'Pixora Funnel Pixel', lastFired: iso(5 * 60_000) }],
});

function query(path: string) {
  const [p, q = ''] = path.split('?');
  return { p, params: new URLSearchParams(q) };
}

export function demoGet(path: string): Promise<unknown> {
  const { p, params } = query(path);
  const range = params.get('range') || '30d';
  switch (p) {
    case '/api/owner/me': return wait({ success: true, email: 'owner@example.com', role: 'super_admin' });
    case '/api/owner/summary': return wait({ success: true, ...summary(range) });
    case '/api/owner/sales': return wait({ success: true, ...sales(range) });
    case '/api/owner/recover': return wait({ success: true, ...recover(params.get('tab') || 'all') });
    case '/api/owner/customers': return wait({ success: true, ...customers(params.get('filter') || 'all') });
    case '/api/owner/traffic': return wait({ success: true, ...traffic(range) });
    case '/api/owner/chats': return wait(params.get('id') ? { success: true, ...chatDetail(params.get('id') as string) } : { success: true, ...chats() });
    case '/api/owner/finance': return wait({ success: true, ...finance() });
    case '/api/owner/meta': return wait({ success: true, ...metaConnection() });
    default: return wait({ success: true });
  }
}

export function demoPost(path: string, body: unknown): Promise<unknown> {
  void body;
  if (path === '/api/owner/meta') return wait({ success: true, ...metaConnection(), synced: 90 });
  return wait({ success: true, settings });
}
