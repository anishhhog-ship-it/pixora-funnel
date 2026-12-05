'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarCheck, ChevronRight, CreditCard, Package, Phone, Plus, Send, Sparkles, Trophy, UserCheck, Users2, Wallet } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import type { SalesDashboardMetrics } from '@/types/sales';
import { PortalCard, PortalErrorState, PortalLoadingState } from '@/components/client-portal/PortalUI';
import { WhatsAppIcon } from '@/components/brand/PixoraBrand';
import { readableError } from '@/lib/readableError';

interface SalesLeadRow { id: string; business_name: string; contact_name?: string | null; phone?: string | null; lead_source: string; stage: string; updated_at?: string; created_at: string }
interface FollowupRow { id: string; business_name: string; notes?: string | null; next_followup_date: string; phone?: string | null }
interface ActivityRow { id: string; title: string; created_at: string; prospect?: { business_name?: string | null } | null }
interface TrendRow { date: string; leads: number; demos: number; conversions: number }

const inr = (value: number) => `₹${Math.round(value).toLocaleString('en-IN')}`;
const waLink = (phone: string) => {
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`;
};
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const ago = (iso: string) => {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 60) return `${minutes || 1}m ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)}h ago`;
  return `${Math.round(minutes / 1440)}d ago`;
};

const STAGES: { key: string; label: string; plus?: string }[] = [
  { key: 'New Lead', label: 'New' },
  { key: 'Qualified', label: 'Qualified' },
  { key: 'Demo Shared', label: 'Demo shared' },
  { key: 'Payment Pending', label: 'Payment pending' },
  { key: 'Won', label: 'Won', plus: 'Activated' },
];
const SOURCES = ['Field Sales', 'Meta Ads', 'WhatsApp', 'Website', 'Referrals', 'Other'];

export default function SalesTodayPage() {
  const [metrics, setMetrics] = useState<SalesDashboardMetrics | null>(null);
  const [recentLeads, setRecentLeads] = useState<SalesLeadRow[]>([]);
  const [followups, setFollowups] = useState<FollowupRow[]>([]);
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  const [trend, setTrend] = useState<TrendRow[]>([]);
  const [pendingAmount, setPendingAmount] = useState(0);
  const [nfcDispatched, setNfcDispatched] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      setError('');
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const res = await fetch('/api/sales/analytics', { headers: { Authorization: session ? `Bearer ${session.access_token}` : '' } });
        const data = await res.json();
        if (!data.success) throw new Error(data.error || 'Your numbers could not be loaded.');
        setMetrics(data.metrics || null);
        setRecentLeads(data.recentLeads || []);
        setFollowups(data.todayFollowups || []);
        setActivity(data.recentActivity || []);
        setTrend(data.performanceTrend || []);
        setPendingAmount(Number(data.paymentPendingAmountInr || 0));
        setNfcDispatched(Number(data.nfcDispatchedCount || 0));
      } catch (e) {
        setError(readableError(e, 'Your numbers could not be loaded.'));
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [reload]);

  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const header = (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#008044]">{today}</p>
        <h1 className="mt-1 text-[28px] leading-tight tracking-[-0.03em] text-[#0B0F0C] sm:text-[34px]">Your sales today</h1>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <Link href="/sales/demo-builder?quick=1" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-black px-5 text-[15px] font-semibold text-white hover:bg-[#1D2420]"><Sparkles className="h-4 w-4 text-[#CEF993]" />New demo</Link>
        <Link href="/sales/leads?new=1" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[#DFE3DF] bg-white px-5 text-[15px] font-semibold text-[#1D2420] hover:bg-[#F3F6F2]"><Plus className="h-4 w-4" />Add lead</Link>
      </div>
    </div>
  );

  if (loading && !metrics) return <div className="space-y-6 pb-10">{header}<PortalLoadingState label="Loading your numbers" /></div>;
  if (error && !metrics) return <div className="space-y-6 pb-10">{header}<PortalErrorState description={error} onRetry={() => setReload((n) => n + 1)} /></div>;

  const m = metrics;
  const total = m?.totalProspects ?? 0;
  const pipeline = (m?.stagePipeline || {}) as Record<string, number>;
  const sources = (m?.leadSourceBreakdown || {}) as Record<string, number>;
  const overdue = m?.overdueFollowups ?? 0;
  const tiles = [
    { label: 'Leads', value: String(total), note: `${m?.newLeads ?? 0} new`, icon: Users2, href: '/sales/leads' },
    { label: 'Demos shared', value: String(m?.demosShared ?? 0), note: `${m?.demosCreated ?? 0} built`, icon: Send, href: '/sales/demos' },
    { label: 'Deals won', value: String(m?.wonDeals ?? 0), note: `${m?.activatedCustomers ?? 0} live`, icon: Trophy, href: '/sales/customers' },
    { label: 'Collected', value: inr(m?.actualRevenueCollectedInr ?? 0), note: 'Verified payments', icon: Wallet, href: '/sales/orders' },
    { label: 'Payment pending', value: String(m?.paymentPendingOrders ?? 0), note: inr(pendingAmount), icon: CreditCard, href: '/sales/orders' },
    { label: 'NFC to ship', value: String(m?.nfcPendingFulfillment ?? 0), note: `${nfcDispatched} dispatched`, icon: Package, href: '/sales/nfc' },
  ];
  const stageMax = Math.max(1, ...STAGES.map((s) => (pipeline[s.key] || 0) + (s.plus ? pipeline[s.plus] || 0 : 0)));
  const sourceMax = Math.max(1, ...SOURCES.map((s) => sources[s] || 0));
  const trendMax = Math.max(1, ...trend.flatMap((t) => [Number(t.leads || 0), Number(t.demos || 0), Number(t.conversions || 0)]));

  return (
    <div className="space-y-5 pb-10 sm:space-y-6">
      {header}

      <div className="grid gap-5 lg:grid-cols-5">
        <PortalCard className="overflow-hidden lg:col-span-3">
          <div className="flex items-center justify-between gap-3 bg-[#0B0F0C] px-5 py-4 text-white sm:px-6">
            <div>
              <h2 className="flex items-center gap-2 text-[17px] font-semibold"><CalendarCheck className="h-[18px] w-[18px] text-[#CEF993]" />Follow-ups today</h2>
              <p className="mt-0.5 text-[13px] text-white/65">{m?.followupsDueToday ?? followups.length} due{overdue > 0 ? ` · ${overdue} overdue` : ''}</p>
            </div>
            <Link href="/sales/tasks" className="inline-flex h-10 shrink-0 items-center rounded-xl bg-[#CEF993] px-4 text-[14px] font-semibold text-black">All tasks</Link>
          </div>
          {followups.length === 0 ? (
            <p className="px-6 py-10 text-center text-[14.5px] text-[#4F5852]">Nothing due today. You are all caught up.</p>
          ) : (
            <ul className="divide-y divide-[#EEF1ED]">
              {followups.map((f) => (
                <li key={f.id} className="flex items-center gap-3 px-5 py-3.5 sm:px-6">
                  <span className="w-14 shrink-0 text-[13px] font-semibold text-[#008044]">{timeOf(f.next_followup_date)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-[#0B0F0C]">{f.business_name}</p>
                    <p className="truncate text-[13px] text-[#6B756E]">{f.notes || 'Follow-up call'}</p>
                  </div>
                  {f.phone && (
                    <div className="flex shrink-0 gap-1.5">
                      <a href={`tel:${f.phone}`} className="grid h-10 w-10 place-items-center rounded-xl border border-[#E6EBE5] text-[#1D2420] hover:bg-[#F3F6F2]" aria-label={`Call ${f.business_name}`}><Phone className="h-4 w-4" /></a>
                      <a href={waLink(f.phone)} target="_blank" rel="noopener noreferrer" className="grid h-10 w-10 place-items-center rounded-xl border border-[#CDEFD9] bg-[#EFFBF3] text-[#1DA851] hover:bg-[#E2F7E9]" aria-label={`WhatsApp ${f.business_name}`}><WhatsAppIcon size={18} /></a>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </PortalCard>

        <PortalCard className="p-5 sm:p-6 lg:col-span-2">
          <h2 className="text-[17px] font-semibold text-[#0B0F0C]">Pipeline</h2>
          <ul className="mt-4 space-y-3">
            {STAGES.map((s) => {
              const value = (pipeline[s.key] || 0) + (s.plus ? pipeline[s.plus] || 0 : 0);
              return (
                <li key={s.key}>
                  <div className="flex items-center justify-between text-[14px]"><span className="text-[#1D2420]">{s.label}</span><b className="font-semibold text-[#0B0F0C]">{value}</b></div>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[#EEF1ED]"><i className="block h-full rounded-full bg-[#00AD5C]" style={{ width: `${(value / stageMax) * 100}%` }} /></div>
                </li>
              );
            })}
          </ul>
          <Link href="/sales/leads" className="mt-5 inline-flex items-center gap-1 text-[14px] font-medium text-[#008044] hover:underline">Open leads<ChevronRight className="h-4 w-4" /></Link>
        </PortalCard>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <Link key={tile.label} href={tile.href} className="rounded-[20px] border border-[#E6EBE5] bg-white p-4 transition hover:border-[#00AD5C]">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#F4FEE7] text-[#008044]"><Icon className="h-[18px] w-[18px]" /></span>
              <p className="mt-3.5 text-[24px] font-semibold leading-none tracking-[-0.02em] text-[#0B0F0C]">{tile.value}</p>
              <p className="mt-1.5 text-[14px] text-[#1D2420]">{tile.label}</p>
              <p className="text-[12.5px] text-[#8A938D]">{tile.note}</p>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <PortalCard className="lg:col-span-2">
          <div className="flex items-center justify-between px-5 pt-5 sm:px-6">
            <h2 className="text-[17px] font-semibold text-[#0B0F0C]">Latest leads</h2>
            <Link href="/sales/leads" className="text-[14px] font-medium text-[#008044] hover:underline">See all</Link>
          </div>
          {recentLeads.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <p className="text-[14.5px] text-[#4F5852]">No leads yet. Build a demo for your first shop.</p>
              <Link href="/sales/demo-builder?quick=1" className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-black px-5 text-[14px] font-semibold text-white"><Sparkles className="h-4 w-4 text-[#CEF993]" />Create a demo</Link>
            </div>
          ) : (
            <ul className="mt-2 divide-y divide-[#EEF1ED]">
              {recentLeads.map((lead) => (
                <li key={lead.id}>
                  <Link href={`/sales/leads?search=${encodeURIComponent(lead.business_name)}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-[#F8FAF7] sm:px-6">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#F4FEE7] text-[14px] font-semibold text-[#008044]">{(lead.business_name || 'B').charAt(0).toUpperCase()}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold text-[#0B0F0C]">{lead.business_name}</p>
                      <p className="truncate text-[13px] text-[#6B756E]">{lead.contact_name || lead.phone || 'Owner'} · {lead.lead_source}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="inline-block rounded-full bg-[#F4FEE7] px-2.5 py-1 text-[12px] font-semibold text-[#0B7A3B]">{lead.stage}</span>
                      <p className="mt-1 text-[12px] text-[#8A938D]">{ago(lead.updated_at || lead.created_at)}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </PortalCard>

        <div className="space-y-5">
          <PortalCard className="p-5 sm:p-6">
            <h2 className="text-[17px] font-semibold text-[#0B0F0C]">Where leads come from</h2>
            <ul className="mt-4 space-y-2.5">
              {SOURCES.map((source) => {
                const value = sources[source] || 0;
                return (
                  <li key={source} className="grid grid-cols-[92px_1fr_32px] items-center gap-3 text-[14px]">
                    <span className="truncate text-[#1D2420]">{source === 'Field Sales' ? 'Field visits' : source}</span>
                    <span className="h-2 overflow-hidden rounded-full bg-[#EEF1ED]"><i className="block h-full rounded-full bg-[#0B0F0C]" style={{ width: `${(value / sourceMax) * 100}%` }} /></span>
                    <b className="text-right font-semibold text-[#0B0F0C]">{value}</b>
                  </li>
                );
              })}
            </ul>
          </PortalCard>

          <PortalCard className="p-5 sm:p-6">
            <h2 className="text-[17px] font-semibold text-[#0B0F0C]">Recent activity</h2>
            {activity.length === 0 ? <p className="mt-4 text-[14px] text-[#6B756E]">Nothing logged yet.</p> : (
              <ul className="mt-3 space-y-3">
                {activity.map((item) => (
                  <li key={item.id} className="flex gap-3">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#00AD5C]" />
                    <div className="min-w-0">
                      <p className="text-[14px] text-[#0B0F0C]">{item.title}{item.prospect?.business_name ? <span className="text-[#6B756E]"> · {item.prospect.business_name}</span> : null}</p>
                      <p className="text-[12px] text-[#8A938D]">{ago(item.created_at)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </PortalCard>
        </div>
      </div>

      {trend.length > 0 && (
        <PortalCard className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[17px] font-semibold text-[#0B0F0C]">Last 30 days</h2>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[#4F5852]">
              <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[#00AD5C]" />Leads</span>
              <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[#ADDD6B]" />Demos</span>
              <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[#0B0F0C]" />Sales</span>
            </div>
          </div>
          <div className="mt-5 grid h-44 items-end gap-3" style={{ gridTemplateColumns: `repeat(${trend.length}, minmax(0, 1fr))` }}>
            {trend.map((t, i) => (
              <div key={`${t.date}-${i}`} className="flex h-full flex-col">
                <div className="flex flex-1 items-end justify-center gap-1">
                  {[{ v: t.leads, c: '#00AD5C' }, { v: t.demos, c: '#ADDD6B' }, { v: t.conversions, c: '#0B0F0C' }].map((bar, j) => (
                    <i key={j} className="block w-2.5 rounded-t-md sm:w-4" style={{ height: `${Math.max(2, (Number(bar.v || 0) / trendMax) * 100)}%`, background: bar.c }} title={String(bar.v || 0)} />
                  ))}
                </div>
                <span className="mt-2 truncate text-center text-[12px] text-[#8A938D]">{t.date}</span>
              </div>
            ))}
          </div>
        </PortalCard>
      )}

      <Link href="/sales/conversions" className="flex items-center gap-3 rounded-[20px] border border-[#DBEFD2] bg-[#F4FEE7] p-4 sm:p-5">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-black text-[#CEF993]"><UserCheck className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1"><b className="block text-[15px] font-semibold text-[#0B0F0C]">Customer said yes?</b><small className="block text-[13.5px] text-[#4F5852]">Close the sale, record payment and hand over their login.</small></span>
        <ChevronRight className="h-5 w-5 shrink-0 text-[#4F5852]" />
      </Link>
    </div>
  );
}
