'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Clock, Loader2, Upload, X } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { inr, partnerFetch, shortDate } from '@/lib/partnerClient';
import { ErrorNote, inputClass } from '../../components';
import WalletTabs from '../WalletTabs';

interface Funds {
  summary: { disbursedPaise: number; approvedSpendPaise: number; returnedPaise: number; outstandingPaise: number };
  nextTranche: { eligibleForReview: boolean; blockers: string[]; cpaPaise: number | null };
  requests: Array<{ id: string; kind: string; requested_paise: number; approved_paise: number | null; status: string; decision_reason: string | null; created_at: string }>;
  spendReports: Array<{ id: string; period_start: string; period_end: string; reported_spend_paise: number; approved_spend_paise: number | null; status: string; review_reason: string | null; partner_campaigns: { name: string } | null }>;
  entries: Array<{ entry_type: string; amount_paise: number; reference: string | null; reason: string; created_at: string }>;
}
interface Campaign { id: string; name: string; status: string }

const OPEN = ['requested', 'eligible', 'approved', 'partially_approved'];
const ENTRY_LABEL: Record<string, string> = { disbursement: 'Advance received', approved_spend: 'Approved spend', unused_returned: 'Unused amount returned', rollover: 'Rolled over', adjustment: 'Adjustment' };

export default function AdFundWalletPage() {
  const [data, setData] = useState<Funds | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [f, c] = await Promise.all([
        partnerFetch<Funds>('/api/partners/funds'),
        partnerFetch<{ campaigns: Campaign[] }>('/api/partners/campaigns'),
      ]);
      setData(f);
      setCampaigns(c.campaigns.filter((x) => x.status !== 'rejected'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the ad fund wallet.');
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const openRequest = data?.requests.find((r) => OPEN.includes(r.status));

  return (
    <>
      <WalletTabs active="ad-fund" />
      <main className="flex flex-col gap-3.5 px-[18px] pt-1.5">
        <ErrorNote message={error} />
        {!data ? <Loader2 className="mx-auto mt-6 h-6 w-6 animate-spin text-[#008044]" aria-label="Loading" /> : (
          <>
            <section aria-label="Balance" className="relative isolate flex flex-col gap-3 overflow-hidden rounded-3xl bg-[#052B27] p-[18px] text-white">
              <div aria-hidden="true" className="absolute -left-20 -top-[100px] -z-10 h-[260px] w-[260px] rounded-full blur-2xl" style={{ background: 'radial-gradient(closest-side, rgba(45,212,191,0.7), rgba(45,212,191,0))' }} />
              <div aria-hidden="true" className="absolute -bottom-[110px] -right-[90px] -z-10 h-[240px] w-[240px] rounded-full blur-2xl" style={{ background: 'radial-gradient(closest-side, rgba(0,128,68,0.55), rgba(0,128,68,0))' }} />
              <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#DDF8B8]">Campaign advance remaining</span>
              <div className={`text-4xl font-semibold tracking-[-0.04em] ${data.summary.outstandingPaise < 0 ? 'text-[#FFD7A3]' : ''}`}>{inr(data.summary.outstandingPaise)}</div>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-[14px] border border-white/20 bg-white/10 p-2.5 backdrop-blur-md"><div className="text-[11px] text-[#C8F2E9]">Advance received</div><div className="text-base font-semibold">{inr(data.summary.disbursedPaise)}</div></div>
                <div className="rounded-[14px] border border-white/20 bg-white/10 p-2.5 backdrop-blur-md"><div className="text-[11px] text-[#C8F2E9]">Approved spend</div><div className="text-base font-semibold">{inr(data.summary.approvedSpendPaise)}</div></div>
              </div>
              <p className="text-[11.5px] leading-relaxed text-[#C8F2E9]">For approved Pixora campaigns only. It isn&apos;t commission and can&apos;t be withdrawn.</p>
            </section>

            <section aria-label="Next tranche" className="flex flex-col gap-2.5 rounded-[18px] border border-[#DBEFD2] bg-white p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold">Next tranche</h2>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${openRequest ? 'bg-[#F4FEE7] text-[#00763F]' : 'bg-[#F1F3EF] text-[#5E625F]'}`}>
                  {openRequest ? (openRequest.status === 'approved' || openRequest.status === 'partially_approved' ? 'Approved · awaiting transfer' : 'In admin review') : data.nextTranche.eligibleForReview ? 'Eligible' : 'Not yet'}
                </span>
              </div>
              {data.nextTranche.blockers.length === 0 ? (
                <p className="flex items-center gap-2 text-[12.5px] text-[#155E4B]"><Check className="h-4 w-4" />All checks passed{data.nextTranche.cpaPaise != null ? ` · cost per sale ${inr(data.nextTranche.cpaPaise)}` : ''}</p>
              ) : (
                <ul className="flex flex-col gap-1.5 text-[12.5px] text-[#4B504C]">
                  {data.nextTranche.blockers.map((b) => <li key={b} className="flex items-start gap-2"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#008044]" />{b}</li>)}
                </ul>
              )}
              {!openRequest && <RequestFunds onDone={load} />}
            </section>

            <SpendReportForm campaigns={campaigns} onDone={load} />

            {data.spendReports.length > 0 && (
              <section aria-label="Spend reports" className="flex flex-col gap-2">
                <h2 className="text-base font-semibold">Spend reports</h2>
                <div className="rounded-[18px] border border-[#ECEEEA] bg-white px-3.5">
                  {data.spendReports.map((r, i) => (
                    <div key={r.id} className={`flex items-center justify-between gap-2 py-3 ${i < data.spendReports.length - 1 ? 'border-b border-[#F0F2EE]' : ''}`}>
                      <span className="flex min-w-0 flex-col"><span className="truncate text-[13px] font-bold">{r.partner_campaigns?.name || 'General'}</span><span className="text-[11.5px] text-[#6B6F6C]">{shortDate(r.period_start)}–{shortDate(r.period_end)}{r.review_reason && r.status !== 'approved' ? ` · ${r.review_reason}` : ''}</span></span>
                      <span className="flex shrink-0 flex-col items-end gap-1"><span className="text-sm font-semibold">{inr(r.approved_spend_paise ?? r.reported_spend_paise)}</span><span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold capitalize ${r.status === 'approved' ? 'bg-[#E5F5EF] text-[#155E4B]' : r.status === 'rejected' ? 'bg-rose-50 text-rose-700' : 'bg-[#FFF4DB] text-[#8A5A00]'}`}>{r.status.replace('_', ' ')}</span></span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {data.entries.length > 0 && (
              <section aria-label="Wallet history" className="rounded-[18px] border border-[#ECEEEA] bg-white px-3.5">
                {data.entries.map((e, i) => {
                  const credit = e.entry_type === 'disbursement' || (e.entry_type === 'adjustment' && e.amount_paise > 0);
                  return (
                    <div key={`${e.created_at}-${i}`} className={`flex items-center justify-between py-3 ${i < data.entries.length - 1 ? 'border-b border-[#F0F2EE]' : ''}`}>
                      <span className="flex flex-col"><span className="text-[13px] font-bold">{ENTRY_LABEL[e.entry_type] || e.entry_type}</span><span className="text-[11.5px] text-[#6B6F6C]">{shortDate(e.created_at)}{e.reference ? ` · ref ••${e.reference.slice(-4)}` : ''}</span></span>
                      <span className={`text-sm font-semibold ${credit ? 'text-[#155E4B]' : e.entry_type === 'rollover' ? 'text-[#5E625F]' : 'text-[#B42318]'}`}>{credit ? '+' : e.entry_type === 'rollover' ? '' : '−'}{inr(Math.abs(e.amount_paise))}</span>
                    </div>
                  );
                })}
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}

function RequestFunds({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('1000');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="h-11 rounded-xl border border-[#DBEFD2] bg-[#F4FEE7] text-[13.5px] font-bold text-[#00763F]">Request funds</button>;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const paise = Math.round(Number(amount) * 100);
    if (!Number.isFinite(paise) || paise <= 0) { setError('Enter an amount'); return; }
    setBusy(true); setError(null);
    try {
      await partnerFetch('/api/partners/funds', { method: 'POST', body: JSON.stringify({ action: 'request_funds', amountPaise: paise, note }) });
      onDone();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not send request'); setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-2.5" noValidate>
      <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-[#2A2E2B]">Amount (₹)<input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" className={inputClass} /></label>
      <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-[#2A2E2B]">Why you need it (optional)<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Scaling the salons campaign" className={inputClass} /></label>
      <ErrorNote message={error} />
      <button type="submit" disabled={busy} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-black text-sm font-bold text-white disabled:opacity-70">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Send request</button>
    </form>
  );
}

function SpendReportForm({ campaigns, onDone }: { campaigns: Campaign[]; onDone: () => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const [campaignId, setCampaignId] = useState('');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [amount, setAmount] = useState('');
  const [files, setFiles] = useState<Array<{ name: string; path: string }>>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    setUploading(true); setError(null);
    try {
      for (const file of Array.from(list).slice(0, 10 - files.length)) {
        if (file.size > 10 * 1024 * 1024) throw new Error(`${file.name} is larger than 10 MB`);
        const slot = await partnerFetch<{ path: string; token: string }>('/api/partners/funds', { method: 'POST', body: JSON.stringify({ action: 'evidence_upload', contentType: file.type }) });
        const { error: upErr } = await supabase.storage.from('partner-evidence').uploadToSignedUrl(slot.path, slot.token, file, { contentType: file.type });
        if (upErr) throw new Error(`Upload failed for ${file.name}`);
        setFiles((prev) => [...prev, { name: file.name, path: slot.path }]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const paise = Math.round(Number(amount) * 100);
    if (!Number.isFinite(paise) || paise < 0 || amount.trim() === '') { setError('Enter the amount spent'); return; }
    if (to < from) { setError('The end date is before the start date'); return; }
    if (!files.length) { setError('Attach at least one Ads Manager screenshot or invoice'); return; }
    setBusy(true); setError(null);
    try {
      await partnerFetch('/api/partners/funds', { method: 'POST', body: JSON.stringify({ action: 'submit_spend', campaignId: campaignId || undefined, periodStart: from, periodEnd: to, reportedSpendPaise: paise, evidencePaths: files.map((f) => f.path) }) });
      setDone(true); setAmount(''); setFiles([]);
      onDone();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not submit'); }
    finally { setBusy(false); }
  };

  return (
    <section aria-label="Report spend" className="flex flex-col gap-3 rounded-[18px] border border-[#ECEEEA] bg-white p-4">
      <h2 className="text-[15px] font-semibold">Report campaign spend</h2>
      {done && <p role="status" className="rounded-xl bg-[#E5F5EF] p-2.5 text-[12.5px] font-semibold text-[#155E4B]">Submitted. Pixora will review it against your evidence.</p>}
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-[#2A2E2B]">Campaign
          <select value={campaignId} onChange={(e) => setCampaignId(e.target.value)} className={inputClass}>
            <option value="">General / not listed</option>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-[#2A2E2B]">From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} /></label>
          <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-[#2A2E2B]">To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} /></label>
        </div>
        <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-[#2A2E2B]">Amount spent (₹)<input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="150" className={inputClass} /></label>
        <label className="flex min-h-16 cursor-pointer items-center justify-center gap-2 rounded-[14px] border-[1.5px] border-dashed border-[#ADDD6B] bg-[#F4FEE7] px-3 text-[13px] font-bold text-[#00763F]">
          {uploading ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <Upload className="h-[18px] w-[18px]" />}
          {uploading ? 'Uploading…' : 'Upload Ads Manager screenshot or invoice'}
          <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" multiple className="sr-only" onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
        </label>
        {files.length > 0 && (
          <ul className="flex flex-col gap-1.5">
            {files.map((f) => (
              <li key={f.path} className="flex items-center justify-between rounded-xl bg-[#F7F8F5] px-3 py-2 text-[12.5px]">
                <span className="truncate">{f.name}</span>
                <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((prev) => prev.filter((x) => x.path !== f.path))} className="ml-2 flex h-8 w-8 items-center justify-center rounded-lg"><X className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
        <ErrorNote message={error} />
        <button type="submit" disabled={busy || uploading} className="flex h-[52px] items-center justify-center gap-2 rounded-[14px] bg-black text-[15px] font-bold text-white disabled:opacity-70">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Submit for review</button>
      </form>
    </section>
  );
}
