export type RangeKey = 'today' | 'yesterday' | '7d' | '30d' | '90d' | '365d';

export interface MetaStatus {
  adsConnected: boolean;
  pixelConnected: boolean;
  conversionsApi: boolean;
  lastSync?: string | null;
  syncError?: string | null;
}

export interface Summary {
  range: { key: RangeKey; from: string; to: string; days: number };
  meta: MetaStatus;
  money: {
    revenue: number; netProfit: number; adSpend: number; roas: number; costPerSale: number; avgMargin: number; sales: number;
    revenueChange: number | null; profitChange: number | null; salesChange: number | null; adSpendChange: number | null;
  };
  funnel: {
    adClicks: number; impressions: number; metaVisits: number; metaAdVisits: number; visits: number; visitors: number;
    signups: number; signupsMeta: number; previews: number; previewsMeta: number; checkouts: number; sales: number; salesMeta: number;
  };
  sources: { source: string; visits: number; signups: number; previews: number; sales: number; revenue: number }[];
  series: { day: string; revenue: number; sales: number; adSpend: number; visits: number; metaVisits: number; previews: number }[];
  todo: { recoverNew: number; checkoutsAbandoned: number; chatsNeedReply: number; bankApprovals: number; openTickets: number };
  latestSales: { id: string; business: string; city: string | null; amount: number; margin: number; paidAt: string; source: string; plan: string | null }[];
}

export interface FinanceSettings {
  gatewayFeePercent: number; pricesIncludeGst: boolean; gstPercent: number; nfcCardCostInr: number;
  nfcShippingCostInr: number; monthlyFixedCostInr: number; salesCommissionPercent: number;
}

export interface SaleItem {
  id: string; orderNo: string | null; business: string; city: string | null; plan: string; channel: string; paidOnline: boolean;
  source: string; sourceLabel: string; paidAt: string;
  price: number; gst: number; gatewayFee: number; productCost: number; partnerCommission: number; salesCommission: number;
  adCost: number; refunds: number; margin: number; marginPercent: number;
}

export interface SalesResponse {
  range: { key: RangeKey; days: number };
  settings: FinanceSettings;
  totals: {
    sales: number; revenue: number; gst: number; gatewayFees: number; productCosts: number; partnerCommissions: number;
    salesCommissions: number; refunds: number; adSpend: number; adSpendWithoutSale: number; fixedCosts: number;
    otherExpenses: number; netProfit: number; roas: number; costPerSale: number; avgMargin: number;
  };
  sales: SaleItem[];
}

export interface RecoverItem {
  key: string; businessId: string | null; leadId: string | null; name: string; business: string | null; city: string | null;
  category: string | null; whatsapp: string | null; whatsappDisplay: string; email: string | null; stage: string; source: string;
  sourceLabel: string; hot: boolean; checkoutAmount: number | null; createdAt: string; lastContactedAt: string | null;
  contactCount: number; note: string | null; previewUrl: string | null; goLiveUrl: string;
}

export interface RecoverResponse {
  counts: { all: number; hot: number; new: number; contacted: number; won: number; withWhatsApp: number };
  items: RecoverItem[];
}

export interface CustomerItem {
  id: string; name: string; city: string | null; category: string | null; plan: string; owner: string | null; email: string | null;
  whatsapp: string | null; whatsappDisplay: string; source: string; sourceLabel: string; paid: number; paidAt: string | null;
  createdAt: string; pageUrl: string | null;
}

export interface CustomersResponse { counts: { all: number; live: number; preview: number }; customers: CustomerItem[] }

export interface TrafficResponse {
  meta: MetaStatus & { urlParameters: string; adSpend: number; linkClicks: number; impressions: number };
  sources: { source: string; label: string; visits: number; visitors: number }[];
  campaigns: { name: string; source: string; visits: number; visitors: number; signups: number; spend: number | null; linkClicks: number | null }[];
  metaCampaigns: { id: string; name: string; spend: number; impressions: number; linkClicks: number }[];
  devices: { label: string; visits: number }[];
  pages: { label: string; visits: number }[];
}

export interface ChatListItem {
  id: string; page: string | null; startedAt: string; lastMessageAt: string; messages: number; whatsapp: string | null;
  whatsappDisplay: string; needsReply: boolean; firstQuestion: string;
}

export interface ChatsResponse { stats: { lastWeek: number; needReply: number; withWhatsApp: number }; conversations: ChatListItem[] }

export interface ChatDetail {
  conversation: { id: string; page: string | null; started_at: string; whatsapp: string | null; whatsappDisplay: string; needs_reply: boolean };
  messages: { role: 'user' | 'bot'; content: string; answer_source: string | null; created_at: string }[];
}

export interface FinanceResponse {
  settings: FinanceSettings;
  expenses: { id: string; day: string; category: string; amount: number; note: string | null }[];
  manualAdSpend: { day: string; amount: number; note: string | null }[];
  meta: MetaStatus;
}

export interface MetaAdAccount { id: string; name: string; currency: string | null; active: boolean }
export interface MetaPixel { id: string; name: string; lastFired: string | null }

export interface MetaConnection {
  connected: boolean;
  tokenSaved: boolean;
  source: 'env' | 'app' | null;
  userName: string | null;
  tokenHint: string | null;
  adAccount: { id: string; name: string | null; currency: string | null } | null;
  pixel: { id: string; name: string | null } | null;
  conversionsApi: boolean;
  connectedAt: string | null;
  lastSync: string | null;
  urlParameters: string;
  accounts?: MetaAdAccount[];
  pixels?: MetaPixel[];
  optionsError?: string;
  synced?: number | null;
  syncError?: string | null;
}
