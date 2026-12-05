'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Loader2, Plus } from 'lucide-react';
import { adminFetch } from '@/lib/adminClient';
import { readableError } from '@/lib/readableError';

interface PartnerRow {
  id: string;
  code: string;
  display_name: string;
  legal_name: string;
  city: string | null;
  status: string;
  verification_status: string;
  funding_status: string;
  bank_verified: boolean;
  partner_members: Array<{ email: string; role: string; status: string }>;
}

const STATUS_CLS: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-800',
  approved: 'bg-blue-50 text-blue-800',
  applied: 'bg-amber-50 text-amber-800',
  paused: 'bg-slate-100 text-slate-700',
  suspended: 'bg-rose-50 text-rose-700',
  terminated: 'bg-slate-100 text-slate-500',
};

const input = 'h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-[15px] outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100';

export default function AdminAgenciesPage() {
  const [rows, setRows] = useState<PartnerRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await adminFetch<{ partners: PartnerRow[] }>(`/api/admin/partners${filter ? `?status=${filter}` : ''}`);
      setRows(data.partners);
    } catch (err) {
      setError(readableError(err, 'Could not load agencies'));
    }
  }, [filter]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Partners</h1>
          <p className="text-sm text-slate-500">Approve partner agencies and manage their ad fund, commission and payouts.</p>
        </div>
        <button type="button" onClick={() => setCreating((v) => !v)} className="flex h-11 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white"><Plus className="h-4 w-4" />New agency</button>
      </div>

      {creating && <CreateAgency onDone={() => { setCreating(false); load(); }} />}

      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Filter">
        {['', 'applied', 'approved', 'active', 'paused', 'suspended'].map((s) => (
          <button key={s || 'all'} type="button" role="tab" aria-selected={filter === s} onClick={() => setFilter(s)}
            className={`h-10 shrink-0 rounded-full px-4 text-sm ${filter === s ? 'bg-slate-900 font-bold text-white' : 'border border-slate-200 bg-white font-semibold text-slate-600'}`}>
            {s ? s[0].toUpperCase() + s.slice(1) : 'All'}
          </button>
        ))}
      </div>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {!rows ? <Loader2 className="mx-auto h-6 w-6 animate-spin text-blue-600" aria-label="Loading" /> : rows.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">No agencies yet. Add your first agency partner.</p>
      ) : (
        <ul className="space-y-2.5">
          {rows.map((p) => (
            <li key={p.id}>
              <Link href={`/admin/agencies/${p.id}`} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 hover:border-slate-300">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-xs font-semibold text-blue-700">{p.code}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold text-slate-900">{p.display_name}</span>
                  <span className="block truncate text-xs text-slate-500">{p.city || 'City not set'} · {p.partner_members?.[0]?.email || 'no login invited'}</span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold capitalize ${STATUS_CLS[p.status] || 'bg-slate-100 text-slate-700'}`}>{p.status}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${p.verification_status === 'verified' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>ID {p.verification_status}</span>
                    {!p.bank_verified && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">Bank not verified</span>}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CreateAgency({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState({ legalName: '', displayName: '', contactEmail: '', ownerEmail: '', ownerName: '', contactPhone: '', city: '', metaBusinessId: '', metaAdAccountId: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.legalName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contactEmail)) { setError('Legal name and a valid contact email are required'); return; }
    setBusy(true); setError(null);
    try {
      await adminFetch('/api/admin/partners', { method: 'POST', body: JSON.stringify({ ...form, reason: 'Agency onboarded from admin panel' }) });
      onDone();
    } catch (err) { setError(readableError(err, 'Could not create agency')); setBusy(false); }
  };
  const field = (k: keyof typeof form, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700">{label}<input value={form[k]} onChange={set(k)} className={input} {...props} /></label>
  );
  return (
    <form onSubmit={submit} noValidate className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
      {field('legalName', 'Legal name')}
      {field('displayName', 'Display name')}
      {field('contactEmail', 'Contact email', { type: 'email', autoComplete: 'off' })}
      {field('contactPhone', 'Contact phone', { inputMode: 'tel' })}
      {field('ownerName', 'Owner name')}
      {field('ownerEmail', 'Owner login email (gets the invite)', { type: 'email', autoComplete: 'off' })}
      {field('city', 'City')}
      {field('metaBusinessId', 'Meta Business ID', { inputMode: 'numeric' })}
      {field('metaAdAccountId', 'Meta Ad Account ID')}
      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 sm:col-span-2">{error}</p>}
      <button type="submit" disabled={busy} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-bold text-white disabled:opacity-70 sm:col-span-2">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Create agency and invite owner</button>
    </form>
  );
}
