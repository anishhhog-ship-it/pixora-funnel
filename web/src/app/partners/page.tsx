'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ChevronRight, IndianRupee, Send, Loader2 } from 'lucide-react';
import { inr, partnerFetch, pct, shortDate } from '@/lib/partnerClient';
import { usePartner } from './PartnerContext';
import { StatusChip } from './components';

interface CommissionData {
  month: string;
  verifiedSalesThisMonth: number;
  currentTier: { rateBps: number; nextSaleNumber: number } | null;
  tiers: Array<{ fromSale: number; toSale: number | null; rateBps: number }>;
  totals: { pendingPaise: number; approvedUnpaidPaise: number; paidPaise: number };
  entries: Array<{ id: string; type: string; status: string; month: string; amountPaise: number; holdUntil: string | null; orderNo: string | null; plan: string | null; capturedAt: string | null }>;
}
interface FundData {
  summary: { disbursedPaise: number; approvedSpendPaise: number; outstandingPaise: number };
  nextTranche: { eligibleForReview: boolean; blockers: string[]; cpaPaise: number | null };
  requests: Array<{ kind: string; status: string }>;
}
interface ActivityData {
  funnel: { clicks: number; registrations: number; sales: number };
  campaigns: Array<{ spendPaise: number }>;
}

const MONTH_NAME = (key: string) => new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', timeZone: 'UTC' });

export default function PartnerOverview() {
  const me = usePartner();
  const [commission, setCommission] = useState<CommissionData | null>(null);
  const [funds, setFunds] = useState<FundData | null>(null);
  const [activity, setActivity] = useState<ActivityData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      partnerFetch<CommissionData>('/api/partners/commissions'),
      partnerFetch<FundData>('/api/partners/funds'),
      partnerFetch<ActivityData>('/api/partners/activity?period=month'),
    ])
      .then(([c, f, a]) => { setCommission(c); setFunds(f); setActivity(a); })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load your dashboard.'));
  }, []);

  const monthEntries = (commission?.entries || []).filter((e) => e.type === 'accrual' && e.month === commission?.month && e.status !== 'reversed');
  const monthCommission = monthEntries.reduce((s, e) => s + e.amountPaise, 0);
  const sales = commission?.verifiedSalesThisMonth ?? 0;
  const tierEnd = commission?.tiers.find((t) => t.toSale !== null && sales < t.toSale)?.toSale ?? null;
  const nextTier = commission?.tiers.find((t) => t.fromSale > sales);
  const progress = tierEnd ? Math.min(100, Math.round((sales / tierEnd) * 100)) : 100;
  const spend = funds?.summary.approvedSpendPaise ?? 0;
  const totalSalesForCpa = funds?.nextTranche.cpaPaise;
  const openTranche = funds?.requests.find((r) => r.kind === 'tranche' && ['requested', 'eligible', 'approved', 'partially_approved'].includes(r.status));

  return (
    <>
      <header className="flex items-center justify-between px-[18px] pb-2.5 pt-[18px]">
        <div className="flex items-center gap-2.5">
          <Image src="/pixora-mark.png" alt="Pixora" width={34} height={34} className="h-[34px] w-[34px] object-contain" />
          <div className="flex flex-col">
            <span className="text-[15px] font-semibold tracking-tight">{me.partner.display_name}</span>
            <span className="text-[11.5px] font-semibold text-[#5E625F]">Partner {me.partner.code} · <span className="capitalize">{me.partner.status}</span></span>
          </div>
        </div>
      </header>

      <main className="flex flex-col gap-3.5 px-[18px] pt-1.5">
        {error && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}

        <section aria-label="This month" className="relative isolate overflow-hidden rounded-[26px] bg-[#0B0D0C] p-5 text-white">
          <div aria-hidden="true" className="absolute -left-[90px] -top-[110px] -z-10 h-[280px] w-[280px] rounded-full blur-[18px]" style={{ background: 'radial-gradient(closest-side, rgba(0,128,68,0.85), rgba(0,128,68,0))' }} />
          <div aria-hidden="true" className="absolute -bottom-[120px] -right-[80px] -z-10 h-[260px] w-[260px] rounded-full blur-[18px]" style={{ background: 'radial-gradient(closest-side, rgba(124,58,237,0.6), rgba(124,58,237,0))' }} />
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#DBEFD2]">{commission ? `${MONTH_NAME(commission.month)} commission` : 'This month'}</span>
            {commission?.currentTier && (
              <span className="rounded-full bg-[#CEF993] px-2.5 py-1 text-[11px] font-bold text-[#0D0F0E]">Next sale · {pct(commission.currentTier.rateBps)}</span>
            )}
          </div>
          {!commission ? (
            <Loader2 className="mt-4 h-6 w-6 animate-spin text-white/70" aria-label="Loading" />
          ) : (
            <>
              <div className="mt-2.5 text-[38px] font-semibold tracking-[-0.04em]">{inr(monthCommission)}</div>
              <div className="text-[12.5px] text-[#BCC6B9]">{sales} verified {sales === 1 ? 'sale' : 'sales'} · held 14 days before approval</div>
              <div className="mt-4 rounded-2xl border border-white/20 bg-white/10 p-3 backdrop-blur-md">
                <div className="flex justify-between text-xs font-semibold">
                  <span>{tierEnd ? `${sales} of ${tierEnd} sales` : `${sales} sales`}</span>
                  {nextTier && <span className="text-[#DBEFD2]">{nextTier.fromSale - sales} more to reach {pct(nextTier.rateBps)}</span>}
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15">
                  <div className="h-full rounded-full bg-gradient-to-r from-[#9FF0BE] to-[#CEF993]" style={{ width: `${progress}%` }} />
                </div>
                <div className="mt-2 flex justify-between text-[10.5px] text-[#BCC6B9]">
                  {commission.tiers.map((t) => (
                    <span key={t.fromSale}>{t.toSale ? `${t.fromSale}–${t.toSale}` : `${t.fromSale}+`} · {pct(t.rateBps)}</span>
                  ))}
                </div>
              </div>
            </>
          )}
        </section>

        <section aria-label="Key numbers" className="grid grid-cols-2 gap-2.5">
          <Stat label="Verified sales" value={activity ? String(activity.funnel.sales) : '—'} hint="Paid and confirmed" hintClass="text-[#1A8C5B]" />
          <Stat label="Link clicks" value={activity ? String(activity.funnel.clicks) : '—'} hint={activity ? `${activity.funnel.registrations} signups` : ' '} />
          <Stat label="Campaign spend" value={funds ? inr(spend) : '—'} hint="Approved reports" />
          <Stat label="Cost per sale" value={totalSalesForCpa != null ? inr(totalSalesForCpa) : '—'} hint="Spend ÷ verified sales" />
        </section>

        <section aria-label="Wallets" className="flex flex-col gap-2.5">
          <WalletLink href="/partners/wallet" title="Commission wallet" subtitle={commission ? `${inr(commission.totals.pendingPaise)} pending · ${inr(commission.totals.approvedUnpaidPaise)} approved` : 'Loading…'} gradient="from-[#00AD5C] to-[#006B38]" icon={<IndianRupee className="h-5 w-5 text-white" aria-hidden="true" />} />
          <WalletLink href="/partners/wallet/ad-fund" title="Ad fund wallet" subtitle={funds ? `${inr(funds.summary.outstandingPaise)} remaining of ${inr(funds.summary.disbursedPaise)} received` : 'Loading…'} gradient="from-[#6BE39A] to-[#0F9F8A]" icon={<Send className="h-5 w-5 text-white" aria-hidden="true" />} />
        </section>

        {funds && (
          <section aria-label="Next funding" className="flex flex-col gap-2.5 rounded-[18px] border border-[#DBEFD2] bg-white p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">Next ad fund tranche</span>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${openTranche ? 'bg-[#F4FEE7] text-[#00763F]' : 'bg-[#F1F3EF] text-[#5E625F]'}`}>
                {openTranche ? 'In admin review' : funds.nextTranche.eligibleForReview ? 'Eligible' : 'Not yet'}
              </span>
            </div>
            <p className="text-[12.5px] leading-relaxed text-[#4B504C]">
              {openTranche
                ? 'Pixora is reviewing cost per sale, spend and sale quality before approving.'
                : funds.nextTranche.blockers[0] || 'A verified sale makes the next tranche eligible for review.'}
            </p>
          </section>
        )}

        {monthEntries.length > 0 && (
          <section aria-label="Recent sales" className="rounded-[18px] border border-[#ECEEEA] bg-white px-4 py-1.5">
            {monthEntries.slice(0, 4).map((e, i) => (
              <div key={e.id} className={`flex items-center justify-between py-2.5 ${i < Math.min(monthEntries.length, 4) - 1 ? 'border-b border-[#F0F2EE]' : ''}`}>
                <span className="flex flex-col">
                  <span className="text-[13px] font-semibold">Order {e.orderNo ? `${e.orderNo.slice(0, 10)}…` : '—'}</span>
                  <span className="text-[11.5px] text-[#6B6F6C]">{e.plan === 'lifetime_software_nfc' ? 'Lifetime + NFC' : 'Lifetime'} · paid {shortDate(e.capturedAt)}</span>
                </span>
                <StatusChip status={e.status} holdUntil={e.holdUntil} />
              </div>
            ))}
          </section>
        )}
      </main>
    </>
  );
}

function Stat({ label, value, hint, hintClass = 'text-[#5E625F]' }: { label: string; value: string; hint: string; hintClass?: string }) {
  return (
    <div className="rounded-[18px] border border-[#ECEEEA] bg-white p-3.5">
      <div className="text-[11.5px] font-semibold text-[#5E625F]">{label}</div>
      <div className="mt-1 text-[22px] font-semibold tracking-tight">{value}</div>
      <div className={`text-[11px] ${hintClass}`}>{hint}</div>
    </div>
  );
}

function WalletLink({ href, title, subtitle, gradient, icon }: { href: string; title: string; subtitle: string; gradient: string; icon: React.ReactNode }) {
  return (
    <Link href={href} className="flex items-center gap-3 rounded-[18px] border border-[#ECEEEA] bg-white px-4 py-3.5">
      <span className={`flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${gradient}`}>{icon}</span>
      <span className="flex flex-1 flex-col"><span className="text-sm font-bold">{title}</span><span className="text-xs text-[#5E625F]">{subtitle}</span></span>
      <ChevronRight className="h-4 w-4 text-[#6B6F6C]" aria-hidden="true" />
    </Link>
  );
}
