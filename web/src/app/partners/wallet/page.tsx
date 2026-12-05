'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { inr, partnerFetch, pct, shortDate } from '@/lib/partnerClient';
import { ErrorNote, StatusChip } from '../components';
import WalletTabs from './WalletTabs';

interface Commission {
  month: string;
  verifiedSalesThisMonth: number;
  tiers: Array<{ fromSale: number; toSale: number | null; rateBps: number }>;
  holdDays: number | null;
  totals: { pendingPaise: number; approvedUnpaidPaise: number; inPayoutPaise: number; paidPaise: number; reversalsPaise: number };
  entries: Array<{ id: string; type: string; status: string; month: string; saleNumber: number | null; rateBps: number; commissionablePaise: number; amountPaise: number; capturedAt: string | null; holdUntil: string | null; reason: string | null; orderNo: string | null; plan: string | null }>;
  payouts: Array<{ id: string; period_month: string; gross_commission_paise: number; gst_on_commission_paise: number; tds_paise: number; net_payout_paise: number; status: string; method: string | null; bank_reference: string | null; paid_at: string | null; target_payout_date: string | null; tds_certificate_status: string }>;
}

const MONTH_NAME = (key: string) => new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export default function CommissionWalletPage() {
  const [data, setData] = useState<Commission | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    partnerFetch<Commission>('/api/partners/commissions')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load commission.'));
  }, []);

  const sales = data?.verifiedSalesThisMonth ?? 0;
  const currentTierIdx = data ? data.tiers.findIndex((t) => sales + 1 >= t.fromSale && (t.toSale === null || sales + 1 <= t.toSale)) : -1;

  return (
    <>
      <WalletTabs active="commission" />
      <main className="flex flex-col gap-3.5 px-[18px] pt-1.5">
        <ErrorNote message={error} />
        {!data ? <Loader2 className="mx-auto mt-6 h-6 w-6 animate-spin text-[#008044]" aria-label="Loading" /> : (
          <>
            <section aria-label="Totals" className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl border border-[#F6DFA6] bg-[#FFF8E8] p-3"><div className="text-[11px] font-bold text-[#8A5A00]">Pending</div><div className="mt-1 text-[17px] font-semibold text-[#5C3C00]">{inr(data.totals.pendingPaise)}</div><div className="text-[10.5px] text-[#8A5A00]">{data.holdDays ?? 14}-day hold</div></div>
              <div className="rounded-2xl border border-[#ECEEEA] bg-white p-3"><div className="text-[11px] font-bold text-[#00763F]">Approved</div><div className="mt-1 text-[17px] font-semibold">{inr(data.totals.approvedUnpaidPaise + data.totals.inPayoutPaise)}</div><div className="text-[10.5px] text-[#6B6F6C]">Ready to pay</div></div>
              <div className="rounded-2xl border border-[#ECEEEA] bg-white p-3"><div className="text-[11px] font-bold text-[#155E4B]">Paid</div><div className="mt-1 text-[17px] font-semibold">{inr(data.totals.paidPaise)}</div><div className="text-[10.5px] text-[#6B6F6C]">All time</div></div>
            </section>

            <section aria-label="Tiers" className="flex flex-col gap-2.5 rounded-[18px] border border-[#ECEEEA] bg-white p-4">
              <div className="flex items-center justify-between"><h2 className="text-[15px] font-semibold">{MONTH_NAME(data.month).split(' ')[0]} tiers</h2><span className="text-[11.5px] text-[#6B6F6C]">Resets on the 1st</span></div>
              <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${data.tiers.length}, minmax(0, 1fr))` }}>
                {data.tiers.map((t, i) => {
                  const here = i === currentTierIdx;
                  const away = t.fromSale - (sales + 1);
                  return (
                    <div key={t.fromSale} className={`rounded-[14px] p-2.5 text-center ${here ? 'border-2 border-[#008044] bg-[#F4FEE7]' : 'border border-[#E5E9E2]'}`}>
                      <div className={`text-lg font-semibold ${here ? 'text-[#00763F]' : ''}`}>{pct(t.rateBps)}</div>
                      <div className={`text-[11px] font-semibold ${here ? 'text-[#00763F]' : 'text-[#5E625F]'}`}>Sales {t.toSale ? `${t.fromSale}–${t.toSale}` : `${t.fromSale}+`}</div>
                      <div className={`mt-1 rounded-full py-0.5 text-[10.5px] ${here ? 'bg-black font-bold text-white' : 'text-[#6B6F6C]'}`}>{here ? "You're here" : away > 0 ? `${away} sales away` : 'Done'}</div>
                    </div>
                  );
                })}
              </div>
              <p className="text-[11.5px] leading-relaxed text-[#6B6F6C]">Each sale earns its own tier rate. Commission is on the software price excluding GST; the NFC card is not included.</p>
            </section>

            <section aria-label="Sales" className="flex flex-col gap-2">
              <h2 className="text-base font-semibold">Commission history</h2>
              {data.entries.length === 0 ? (
                <p className="rounded-2xl border border-[#ECEEEA] bg-white p-4 text-[13px] text-[#5E625F]">Your first verified sale will appear here.</p>
              ) : (
                <div className="rounded-[18px] border border-[#ECEEEA] bg-white px-3.5">
                  {data.entries.map((e, i) => (
                    <div key={e.id} className={`flex items-center justify-between gap-2.5 py-3 ${i < data.entries.length - 1 ? 'border-b border-[#F0F2EE]' : ''}`}>
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate text-[13px] font-bold">
                          {e.type === 'accrual' ? `Sale ${e.saleNumber ?? ''} · ${e.orderNo ? `${e.orderNo.slice(0, 10)}…` : ''}` : e.type === 'reversal' ? 'Reversal' : 'Adjustment'}
                        </span>
                        <span className="text-[11.5px] text-[#6B6F6C]">
                          {e.type === 'accrual'
                            ? `${e.plan === 'lifetime_software_nfc' ? 'Lifetime + NFC · NFC excluded' : 'Lifetime'} · ${pct(e.rateBps)} of ${inr(e.commissionablePaise)}`
                            : e.reason || ''}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className={`text-sm font-semibold ${e.amountPaise < 0 ? 'text-[#B42318]' : ''}`}>{inr(e.amountPaise)}</span>
                        <StatusChip status={e.status} holdUntil={e.holdUntil} />
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section aria-label="Payouts" className="relative isolate flex flex-col gap-3 overflow-hidden rounded-[22px] bg-[#0B0D0C] p-[18px] text-white">
              <div aria-hidden="true" className="absolute -right-[70px] -top-[90px] -z-10 h-[240px] w-[240px] rounded-full blur-2xl" style={{ background: 'radial-gradient(closest-side, rgba(0,128,68,0.75), rgba(0,128,68,0))' }} />
              <div className="flex items-center justify-between"><span className="text-sm font-bold">Payouts</span><span className="text-[11.5px] font-bold text-[#DBEFD2]">15th of next month · NEFT/IMPS</span></div>
              {data.payouts.length === 0 ? (
                <p className="text-[12.5px] leading-relaxed text-[#BCC6B9]">Approved commission is paid monthly with a statement showing gross commission, GST on commission (if you&apos;re GST-registered), TDS withheld, and the net amount sent to your bank.</p>
              ) : data.payouts.map((p) => (
                <div key={p.id} className="flex flex-col gap-1.5 rounded-[14px] border border-white/15 bg-white/10 p-3 text-[12.5px] backdrop-blur-md">
                  <div className="flex justify-between font-bold"><span>{MONTH_NAME(p.period_month)}</span><span className="capitalize">{p.status}</span></div>
                  <div className="flex justify-between"><span className="text-[#CFD8CB]">Gross commission</span><span>{inr(p.gross_commission_paise)}</span></div>
                  {p.gst_on_commission_paise > 0 && <div className="flex justify-between"><span className="text-[#CFD8CB]">+ GST on commission</span><span>{inr(p.gst_on_commission_paise)}</span></div>}
                  {p.tds_paise > 0 && <div className="flex justify-between"><span className="text-[#CFD8CB]">− TDS withheld</span><span>{inr(p.tds_paise)}</span></div>}
                  <div className="flex justify-between font-bold"><span>Net to your bank</span><span>{inr(p.net_payout_paise)}</span></div>
                  <div className="text-[11px] text-[#BCC6B9]">{p.status === 'paid' ? `Paid ${shortDate(p.paid_at)} · ${p.method} ref ${p.bank_reference}` : p.target_payout_date ? `Planned ${shortDate(p.target_payout_date)}` : ''}{p.tds_certificate_status === 'pending' ? ' · TDS certificate pending' : p.tds_certificate_status === 'issued' ? ' · TDS certificate issued' : ''}</div>
                </div>
              ))}
            </section>
          </>
        )}
      </main>
    </>
  );
}
