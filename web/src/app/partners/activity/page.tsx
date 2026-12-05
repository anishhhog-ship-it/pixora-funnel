'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { inr, partnerFetch } from '@/lib/partnerClient';
import { ErrorNote, PageHeader } from '../components';

type Period = '7d' | 'month' | 'all';
interface Activity {
  funnel: { clicks: number; registrations: number; profiles: number; drafts: number; checkouts: number; sales: number };
  campaigns: Array<{ id: string; name: string; metaCampaignId: string | null; status: string; clicks: number; spendPaise: number; sales: number; cpaPaise: number | null }>;
}

const STEPS: Array<{ key: keyof Activity['funnel']; label: string; bar: string; track: string }> = [
  { key: 'clicks', label: 'Link clicks', bar: 'bg-[#008044]', track: 'bg-[#F4FEE7]' },
  { key: 'registrations', label: 'Registrations', bar: 'bg-[#00AD5C]', track: 'bg-[#F4FEE7]' },
  { key: 'profiles', label: 'Business profiles', bar: 'bg-[#22B8D6]', track: 'bg-[#F4FEE7]' },
  { key: 'drafts', label: 'Draft funnels', bar: 'bg-[#1BA6C2]', track: 'bg-[#F4FEE7]' },
  { key: 'checkouts', label: 'Checkout started', bar: 'bg-[#1FA383]', track: 'bg-[#E5F5EF]' },
  { key: 'sales', label: 'Verified sales', bar: 'bg-[#0F7A5F]', track: 'bg-[#E5F5EF]' },
];

export default function PartnerActivityPage() {
  const [period, setPeriod] = useState<Period>('month');
  const [data, setData] = useState<Activity | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    partnerFetch<Activity>(`/api/partners/activity?period=${period}`)
      .then((d) => { if (!cancelled) { setData(d); setError(null); } })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load activity.'); });
    return () => { cancelled = true; };
  }, [period]);

  const max = Math.max(1, data?.funnel.clicks ?? 1);
  const signups = data?.funnel.registrations ?? 0;

  return (
    <>
      <PageHeader
        title="Activity"
        subtitle="Counted from real signups and payments"
        right={
          <div role="tablist" aria-label="Period" className="flex rounded-xl bg-[#EDF0EA] p-[3px]">
            {(['7d', 'month', 'all'] as Period[]).map((p) => (
              <button key={p} type="button" role="tab" aria-selected={period === p} onClick={() => { setData(null); setPeriod(p); }}
                className={`h-9 rounded-[9px] px-2.5 text-xs ${period === p ? 'bg-white font-bold text-[#0D0F0E] shadow-sm' : 'font-semibold text-[#5E625F]'}`}>
                {p === '7d' ? '7d' : p === 'month' ? 'Month' : 'All'}
              </button>
            ))}
          </div>
        }
      />
      <main className="flex flex-col gap-3.5 px-[18px] pt-3">
        <ErrorNote message={error} />
        <section aria-label="Customer funnel" className="flex flex-col gap-2.5 rounded-[22px] border border-[#ECEEEA] bg-white p-4">
          <h2 className="mb-0.5 text-[15px] font-semibold">From ad click to verified sale</h2>
          {!data ? <Loader2 className="h-5 w-5 animate-spin text-[#008044]" aria-label="Loading" /> : STEPS.map((s) => {
            const value = data.funnel[s.key];
            const extra = s.key === 'registrations' && data.funnel.clicks > 0
              ? ` · ${((value / data.funnel.clicks) * 100).toFixed(1)}%`
              : s.key === 'sales' && signups > 0 ? ` · ${((value / signups) * 100).toFixed(1)}% of signups` : '';
            return (
              <div key={s.key} className="flex flex-col gap-1">
                <div className="flex justify-between text-[12.5px]"><span className="font-semibold">{s.label}</span><span className="font-semibold">{value}<span className="font-semibold text-[#6B6F6C]">{extra}</span></span></div>
                <div className={`h-2.5 rounded-full ${s.track}`}><div className={`h-full rounded-full ${s.bar}`} style={{ width: `${Math.max(value > 0 ? 3 : 0, Math.round((value / max) * 100))}%` }} /></div>
              </div>
            );
          })}
          <p className="mt-1 text-[11.5px] leading-relaxed text-[#6B6F6C]">A sale counts only after the payment is confirmed. Ad platform &quot;purchases&quot; are not used.</p>
        </section>

        <section aria-label="Campaigns" className="flex flex-col gap-2.5">
          <h2 className="text-base font-semibold">Campaigns</h2>
          {data && data.campaigns.length === 0 && <p className="rounded-2xl border border-[#ECEEEA] bg-white p-4 text-[13px] text-[#5E625F]">Propose a campaign on the Links tab to track results per campaign.</p>}
          {data?.campaigns.map((c) => (
            <div key={c.id} className="flex flex-col gap-2.5 rounded-[18px] border border-[#ECEEEA] bg-white p-3.5">
              <div className="flex items-start justify-between gap-2">
                <span className="flex flex-col"><span className="text-sm font-bold">{c.name}</span>{c.metaCampaignId && <span className="text-[11.5px] text-[#6B6F6C]">Meta campaign {c.metaCampaignId}</span>}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${c.status === 'active' || c.status === 'approved' ? 'bg-[#E5F5EF] text-[#155E4B]' : 'bg-[#FFF4DB] text-[#8A5A00]'}`}>{c.status === 'pending_approval' ? 'Waiting for approval' : c.status}</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Mini label="Spend" value={inr(c.spendPaise)} />
                <Mini label="Sales" value={String(c.sales)} />
                <Mini label="Cost/sale" value={c.cpaPaise != null ? inr(c.cpaPaise) : '—'} />
              </div>
            </div>
          ))}
          <p className="text-[11.5px] text-[#6B6F6C]">Spend comes from your approved spend reports.</p>
        </section>
      </main>
    </>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl bg-[#F7F8F5] p-2.5"><div className="text-[11px] text-[#6B6F6C]">{label}</div><div className="text-[15px] font-semibold">{value}</div></div>;
}
