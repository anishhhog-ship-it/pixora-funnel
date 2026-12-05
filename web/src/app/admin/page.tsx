'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Building2, ChevronRight, Clock, LifeBuoy, MapPin, Monitor, MoreHorizontal, Package, Star, UserX, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { getAdminDashboardData, updateDashboardStatus } from '@/services/adminService';
import { PortalCard, PortalErrorState, PortalLoadingState } from '@/components/client-portal/PortalUI';
import { AdminAccountStatusChart, AdminGrowthChart } from './AdminCharts';
import { readableError } from '@/lib/readableError';

interface AdminKpis { totalCustomers: number; totalBusinesses: number; activeDashboards: number; activeTrials: number; suspendedAccounts: number; connectedGoogle: number }
interface GrowthPoint { name: string; newCustomers: number; activeBusinesses: number; qrScans: number; reviews: number }
interface StatusPoint { name: string; value: number; color: string }
interface RecentCustomer { customerId: string; businessId: string | null; initials: string; bg: string; name: string; email: string; business: string; category: string; plan: string; trialStatus: string; trialLeft: string; dash: string; signup: string; active: string }
interface ExpiringTrial { initials: string; bg: string; name: string; category: string; time: string; danger: boolean }
interface RecentOrder { id: string; customer: string; products: string; amount: string; status: string; statusColor: string }
interface AdminDashboardData {
  kpis: AdminKpis;
  trends: AdminKpis;
  growthData: GrowthPoint[];
  accountStatusData: StatusPoint[];
  totalAccounts: number;
  recentCustomers: RecentCustomer[];
  trialExpiring: ExpiringTrial[];
  recentOrders: RecentOrder[];
  googleIntegrationStatus: { connected: number; disconnected: number; reconnect: number; pending: number; failed: number; total: number };
  supportTickets: { open: number; pending: number; resolved: number; high: number };
}

const PERIODS = [7, 30, 90, 365];
const SERIES = [
  { key: 'newCustomers', label: 'New customers', color: '#00AD5C' },
  { key: 'activeBusinesses', label: 'Active businesses', color: '#10B981' },
  { key: 'qrScans', label: 'QR scans', color: '#A855F7' },
  { key: 'reviews', label: 'Reviews', color: '#F97316' },
];

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

const statusTone = (status: string) =>
  status === 'Active' ? 'bg-[#E4F8EC] text-[#0B7A3B]' : status === 'Suspended' ? 'bg-[#FFE9E6] text-[#A1281A]' : 'bg-[#FFF4D6] text-[#8A5A00]';

export default function AdminOverviewPage() {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [days, setDays] = useState(30);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      setLoading(true);
      setError('');
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error('Your admin session has expired. Sign in again.');
        const result = (await getAdminDashboardData(session.access_token, days)) as AdminDashboardData;
        if (!cancelled) setData(result);
      } catch (err) {
        if (!cancelled) setError(readableError(err, 'The overview could not be loaded.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadData();
    return () => { cancelled = true; };
  }, [days, reload]);

  const setBusinessStatus = async (customer: RecentCustomer, status: 'active' | 'suspended') => {
    if (!customer.businessId) return;
    setActionError('');
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Your admin session has expired.');
      await updateDashboardStatus(session.access_token, customer.businessId, status, status === 'suspended' ? 'Suspended by administrator' : 'Reactivated by administrator');
      setData((current) => current ? { ...current, recentCustomers: current.recentCustomers.map((item) => item.businessId === customer.businessId ? { ...item, dash: status === 'suspended' ? 'Suspended' : 'Active' } : item) } : current);
      setOpenMenu(null);
    } catch (err) {
      setActionError(readableError(err, 'Unable to update the business.'));
    }
  };

  const header = (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#008044]">{greeting()}</p>
        <h1 className="mt-1 text-[28px] leading-tight tracking-[-0.03em] text-[#0B0F0C] sm:text-[34px]">Pixora at a glance</h1>
      </div>
      <div className="flex w-full rounded-2xl border border-[#E6EBE5] bg-white p-1 sm:w-auto" role="tablist" aria-label="Time period">
        {PERIODS.map((value) => (
          <button key={value} type="button" role="tab" aria-selected={days === value} onClick={() => setDays(value)} className={`h-10 flex-1 rounded-xl px-3.5 text-[14px] font-medium transition sm:flex-none ${days === value ? 'bg-black text-white' : 'text-[#4F5852] hover:bg-[#F3F6F2]'}`}>
            {value === 365 ? '1 year' : `${value} days`}
          </button>
        ))}
      </div>
    </div>
  );

  if (loading && !data) return <div className="space-y-6 pb-10">{header}<PortalLoadingState label="Loading the overview" /></div>;
  if (error && !data) return <div className="space-y-6 pb-10">{header}<PortalErrorState description={error} onRetry={() => setReload((n) => n + 1)} /></div>;
  if (!data) return null;

  const { kpis, trends, growthData, accountStatusData, totalAccounts, recentCustomers, trialExpiring, recentOrders, googleIntegrationStatus: gi, supportTickets: st } = data;

  const tiles = [
    { label: 'Customers', value: kpis.totalCustomers, trend: trends.totalCustomers, icon: Users, href: '/admin/customers' },
    { label: 'Businesses', value: kpis.totalBusinesses, trend: trends.totalBusinesses, icon: Building2, href: '/admin/businesses' },
    { label: 'Live pages', value: kpis.activeDashboards, trend: trends.activeDashboards, icon: Monitor, href: '/admin/businesses' },
    { label: 'Active trials', value: kpis.activeTrials, trend: trends.activeTrials, icon: Clock, href: '/admin/trials' },
    { label: 'Suspended', value: kpis.suspendedAccounts, trend: trends.suspendedAccounts, icon: UserX, href: '/admin/businesses', invert: true },
    { label: 'Google linked', value: kpis.connectedGoogle, trend: trends.connectedGoogle, icon: MapPin, href: '/admin/google-integrations' },
  ];

  const attention = [
    st.open + st.pending > 0 && { label: `${st.open + st.pending} support ticket${st.open + st.pending === 1 ? '' : 's'} waiting`, detail: st.high ? `${st.high} high priority` : 'Reply from Support', href: '/admin/support', icon: LifeBuoy, danger: st.high > 0 },
    trialExpiring.length > 0 && { label: `${trialExpiring.length} trial${trialExpiring.length === 1 ? '' : 's'} ending soon`, detail: trialExpiring.slice(0, 2).map((t) => t.name).join(', '), href: '/admin/trials', icon: Clock, danger: trialExpiring.some((t) => t.danger) },
    gi.reconnect + gi.failed > 0 && { label: `${gi.reconnect + gi.failed} Google link${gi.reconnect + gi.failed === 1 ? '' : 's'} need a fix`, detail: 'Check the business review links', href: '/admin/google-integrations', icon: MapPin, danger: false },
    kpis.suspendedAccounts > 0 && { label: `${kpis.suspendedAccounts} suspended account${kpis.suspendedAccounts === 1 ? '' : 's'}`, detail: 'Review and reactivate if paid', href: '/admin/businesses', icon: UserX, danger: false },
  ].filter(Boolean) as { label: string; detail: string; href: string; icon: typeof Users; danger: boolean }[];

  const giRows = [
    { label: 'Linked', value: gi.connected, color: '#00AD5C' },
    { label: 'Not linked', value: gi.disconnected, color: '#C9D1CB' },
    { label: 'Pending', value: gi.pending, color: '#F5B400' },
    { label: 'Needs a fix', value: gi.reconnect + gi.failed, color: '#E5484D' },
  ];

  return (
    <div className="space-y-5 pb-10 sm:space-y-6">
      {header}
      {actionError && <div role="alert" className="rounded-2xl border border-[#F5C2BA] bg-[#FFF1EE] px-4 py-3 text-[14px] text-[#A1281A]">{actionError}</div>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          const good = tile.invert ? tile.trend <= 0 : tile.trend >= 0;
          return (
            <Link key={tile.label} href={tile.href} className="group rounded-[20px] border border-[#E6EBE5] bg-white p-4 transition hover:border-[#00AD5C] sm:p-5">
              <div className="flex items-center justify-between">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#F4FEE7] text-[#008044]"><Icon className="h-[18px] w-[18px]" /></span>
                {tile.trend !== 0 && (
                  <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[12px] font-semibold ${good ? 'bg-[#E4F8EC] text-[#0B7A3B]' : 'bg-[#FFE9E6] text-[#A1281A]'}`}>
                    {tile.trend > 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}{Math.abs(tile.trend)}%
                  </span>
                )}
              </div>
              <p className="mt-4 text-[28px] font-semibold leading-none tracking-[-0.03em] text-[#0B0F0C]">{tile.value.toLocaleString('en-IN')}</p>
              <p className="mt-1.5 text-[14px] text-[#4F5852]">{tile.label}</p>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <PortalCard className="p-5 sm:p-6 lg:col-span-2">
          <h2 className="text-[17px] font-semibold text-[#0B0F0C]">Growth</h2>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
            {SERIES.map((s) => <span key={s.key} className="inline-flex items-center gap-1.5 text-[13px] text-[#4F5852]"><i className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />{s.label}</span>)}
          </div>
          <div className="mt-4 h-[240px] w-full"><AdminGrowthChart data={growthData} /></div>
        </PortalCard>

        <PortalCard className="p-5 sm:p-6">
          <h2 className="text-[17px] font-semibold text-[#0B0F0C]">Needs attention</h2>
          {attention.length === 0 ? (
            <p className="mt-6 rounded-2xl bg-[#F4FEE7] px-4 py-6 text-center text-[14.5px] text-[#1D2420]">All clear. Nothing is waiting on you.</p>
          ) : (
            <div className="mt-3 divide-y divide-[#EEF1ED]">
              {attention.map((item) => {
                const Icon = item.icon;
                return (
                  <Link key={item.label} href={item.href} className="flex items-center gap-3 py-3">
                    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${item.danger ? 'bg-[#FFE9E6] text-[#A1281A]' : 'bg-[#FFF4D6] text-[#8A5A00]'}`}>{item.danger ? <AlertTriangle className="h-[18px] w-[18px]" /> : <Icon className="h-[18px] w-[18px]" />}</span>
                    <span className="min-w-0 flex-1"><b className="block text-[14.5px] font-semibold text-[#0B0F0C]">{item.label}</b><small className="block truncate text-[13px] text-[#6B756E]">{item.detail}</small></span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#9AA39C]" />
                  </Link>
                );
              })}
            </div>
          )}
        </PortalCard>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <PortalCard className="lg:col-span-2">
          <div className="flex items-center justify-between px-5 pt-5 sm:px-6">
            <h2 className="text-[17px] font-semibold text-[#0B0F0C]">New customers</h2>
            <Link href="/admin/customers" className="text-[14px] font-medium text-[#008044] hover:underline">See all</Link>
          </div>
          {recentCustomers.length === 0 ? (
            <p className="px-6 py-10 text-center text-[14.5px] text-[#6B756E]">No customers yet.</p>
          ) : (
            <ul className="mt-2 divide-y divide-[#EEF1ED]">
              {recentCustomers.map((c) => (
                <li key={c.customerId} className="relative flex items-center gap-3 px-5 py-3.5 sm:px-6">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#0B0F0C] text-[13px] font-semibold text-[#CEF993]">{c.initials}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-[#0B0F0C]">{c.business || c.name}</p>
                    <p className="truncate text-[13px] text-[#6B756E]">{c.name} · {c.category || 'No type yet'}</p>
                  </div>
                  <div className="hidden shrink-0 text-right sm:block">
                    <p className="text-[13px] text-[#1D2420]">{c.plan}</p>
                    <p className="text-[12px] text-[#8A938D]">Joined {c.signup}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold ${statusTone(c.dash)}`}>{c.dash === 'Active' ? 'Live' : c.dash === 'Suspended' ? 'Suspended' : 'Preview'}</span>
                  <button type="button" onClick={() => setOpenMenu(openMenu === c.customerId ? null : c.customerId)} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[#6B756E] hover:bg-[#F3F6F2]" aria-label={`Actions for ${c.business || c.name}`} aria-expanded={openMenu === c.customerId}>
                    <MoreHorizontal className="h-5 w-5" />
                  </button>
                  {openMenu === c.customerId && (
                    <>
                      <button type="button" className="fixed inset-0 z-40 cursor-default" aria-label="Close menu" onClick={() => setOpenMenu(null)} />
                      <div className="pxp-pop" style={{ right: 16, top: 'calc(100% - 6px)', width: 220 }} role="menu">
                        <Link href={`/admin/customers?search=${encodeURIComponent(c.email)}`} className="pxp-pop-item" role="menuitem"><Users />View customer</Link>
                        <button type="button" disabled={!c.businessId} onClick={() => void setBusinessStatus(c, c.dash === 'Suspended' ? 'active' : 'suspended')} className={`pxp-pop-item ${c.dash === 'Suspended' ? '' : 'danger'}`} role="menuitem">
                          <UserX />{c.dash === 'Suspended' ? 'Reactivate business' : 'Suspend business'}
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </PortalCard>

        <PortalCard className="p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] font-semibold text-[#0B0F0C]">Accounts</h2>
            <Link href="/admin/businesses" className="text-[14px] font-medium text-[#008044] hover:underline">See all</Link>
          </div>
          <div className="mt-3"><AdminAccountStatusChart data={accountStatusData} total={totalAccounts} /></div>
        </PortalCard>
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        <PortalCard className="p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-[17px] font-semibold text-[#0B0F0C]"><Package className="h-[18px] w-[18px] text-[#008044]" />Recent orders</h2>
            <Link href="/admin/orders" className="text-[14px] font-medium text-[#008044] hover:underline">See all</Link>
          </div>
          {recentOrders.length === 0 ? <p className="py-8 text-center text-[14px] text-[#6B756E]">No orders yet.</p> : (
            <ul className="mt-3 divide-y divide-[#EEF1ED]">
              {recentOrders.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0"><p className="truncate text-[14.5px] font-semibold text-[#0B0F0C]">{o.customer}</p><p className="truncate text-[13px] text-[#6B756E]">{o.id} · {o.products}</p></div>
                  <div className="shrink-0 text-right"><p className="text-[14.5px] font-semibold text-[#0B0F0C]">{o.amount}</p><span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${o.statusColor}`}>{o.status}</span></div>
                </li>
              ))}
            </ul>
          )}
        </PortalCard>

        <PortalCard className="p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-[17px] font-semibold text-[#0B0F0C]"><Star className="h-[18px] w-[18px] text-[#008044]" />Google listings</h2>
            <Link href="/admin/google-integrations" className="text-[14px] font-medium text-[#008044] hover:underline">See all</Link>
          </div>
          <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-[#EEF1ED]">
            {giRows.map((row) => row.value > 0 && <i key={row.label} style={{ width: `${(row.value / Math.max(1, gi.total)) * 100}%`, background: row.color }} />)}
          </div>
          <ul className="mt-4 space-y-2.5">
            {giRows.map((row) => (
              <li key={row.label} className="flex items-center justify-between text-[14px]">
                <span className="flex items-center gap-2 text-[#1D2420]"><i className="h-2.5 w-2.5 rounded-full" style={{ background: row.color }} />{row.label}</span>
                <span className="font-semibold text-[#0B0F0C]">{row.value}<span className="ml-1.5 font-normal text-[#8A938D]">{gi.total ? Math.round((row.value / gi.total) * 100) : 0}%</span></span>
              </li>
            ))}
          </ul>
        </PortalCard>

        <PortalCard className="p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-[17px] font-semibold text-[#0B0F0C]"><LifeBuoy className="h-[18px] w-[18px] text-[#008044]" />Support</h2>
            <Link href="/admin/support" className="text-[14px] font-medium text-[#008044] hover:underline">Open</Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {[
              { label: 'Open', value: st.open, tone: 'bg-[#FFE9E6] text-[#A1281A]' },
              { label: 'Waiting reply', value: st.pending, tone: 'bg-[#FFF4D6] text-[#8A5A00]' },
              { label: 'Resolved', value: st.resolved, tone: 'bg-[#E4F8EC] text-[#0B7A3B]' },
              { label: 'High priority', value: st.high, tone: 'bg-[#F3F6F2] text-[#1D2420]' },
            ].map((item) => (
              <div key={item.label} className={`rounded-2xl px-3.5 py-3 ${item.tone}`}>
                <p className="text-[24px] font-semibold leading-none">{item.value}</p>
                <p className="mt-1.5 text-[13px] font-medium">{item.label}</p>
              </div>
            ))}
          </div>
        </PortalCard>
      </div>
    </div>
  );
}
