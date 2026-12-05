'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ChevronLeft, Loader2, X, FileText, HelpCircle } from 'lucide-react';
import { adminFetch } from '@/lib/adminClient';
import { inr, pct, shortDate } from '@/lib/partnerClient';
import { readableError } from '@/lib/readableError';

/* ------------------------------------------------------------------ types */
interface Partner {
  id: string; code: string; display_name: string; legal_name: string; city: string | null;
  status: string; verification_status: string; funding_status: string; compliance_status: string;
  meta_business_id: string | null; meta_ad_account_id: string | null;
  gst_registered: boolean; gstin: string | null; bank_ifsc: string | null; bank_account_last4: string | null; bank_verified: boolean;
  max_outstanding_fund_paise: number | null; max_allowed_cpa_paise: number | null;
  partner_members: Array<{ email: string; role: string; status: string }>;
}
interface FundsData {
  summary: { disbursedPaise: number; approvedSpendPaise: number; returnedPaise: number; outstandingPaise: number };
  eligibility: { eligibleForReview: boolean; blockers: string[]; cpaPaise: number | null; snapshot: { total: number; openIssues: number; maxOutstandingPaise: number | null; maxAllowedCpaPaise: number | null; trancheAdFundPaise: number } };
  requests: Array<{ id: string; kind: string; requested_paise: number; approved_paise: number | null; status: string; note: string | null; decision_reason: string | null; created_at: string }>;
  spendReports: Array<{ id: string; period_start: string; period_end: string; reported_spend_paise: number; approved_spend_paise: number | null; status: string; evidence_paths: string[]; notes: string | null; partner_campaigns: { name: string } | null }>;
}
interface Entry { id: string; order_id: string | null; entry_type: string; status: string; month_key: string; month_sequence: number | null; rate_bps: number; amount_paise: number; hold_until: string | null; payout_id: string | null; sales_orders: { order_no: string } | null }
interface Payout { id: string; period_month: string; gross_commission_paise: number; gst_on_commission_paise: number; tds_paise: number; net_payout_paise: number; status: string; method: string | null; bank_reference: string | null; tds_certificate_status: string; tax_snapshot: { warnings?: string[] } }

interface FieldSpec { key: string; label: string; type?: 'text' | 'number' | 'month' | 'select' | 'checkbox'; options?: Array<[string, string]>; placeholder?: string; initial?: string | boolean }
interface PendingAction { title: string; description?: string; fields?: FieldSpec[]; run: (values: Record<string, string | boolean>, reason: string) => Promise<unknown> }

const card = 'rounded-[20px] border border-slate-200 bg-white p-4';
const input = 'h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-[15px] outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100';
const btnDark = 'h-12 rounded-xl bg-slate-900 px-4 text-[13.5px] font-bold text-white';
const btnLight = 'h-12 rounded-xl border border-slate-200 bg-white px-4 text-[13.5px] font-bold text-slate-900';
const btnDanger = 'h-12 rounded-xl border border-rose-200 bg-rose-50 px-4 text-[13.5px] font-bold text-rose-700';
const rupeesToPaise = (v: string | boolean | undefined) => Math.round(Number(v) * 100);

/* ------------------------------------------------------------------ page */
export default function AgencyReviewPage() {
  const { id } = useParams<{ id: string }>();
  const [partner, setPartner] = useState<Partner | null>(null);
  const [funds, setFunds] = useState<FundsData | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [action, setAction] = useState<PendingAction | null>(null);
  const [explain, setExplain] = useState<string[] | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, f, c, po] = await Promise.all([
        adminFetch<{ partners: Partner[] }>('/api/admin/partners'),
        adminFetch<FundsData>(`/api/admin/partners/funds?partnerId=${id}`),
        adminFetch<{ entries: Entry[] }>(`/api/admin/partners/commissions?partnerId=${id}`),
        adminFetch<{ payouts: Payout[] }>(`/api/admin/partners/payouts?partnerId=${id}`),
      ]);
      const found = p.partners.find((x) => x.id === id);
      if (!found) throw new Error('Agency not found');
      setPartner(found); setFunds(f); setEntries(c.entries); setPayouts(po.payouts);
    } catch (err) {
      setError(readableError(err, 'Could not load agency'));
    }
  }, [id]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const patchPartner = (body: Record<string, unknown>, reason: string) =>
    adminFetch('/api/admin/partners', { method: 'PATCH', body: JSON.stringify({ partnerId: id, reason, ...body }) });
  const fundAction = (body: Record<string, unknown>, reason: string) =>
    adminFetch('/api/admin/partners/funds', { method: 'POST', body: JSON.stringify({ reason, ...body }) });

  const months = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const e of entries) map.set(e.month_key, [...(map.get(e.month_key) || []), e]);
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [entries]);

  const openRequest = funds?.requests.find((r) => ['requested', 'eligible'].includes(r.status));
  const approvedRequest = funds?.requests.find((r) => ['approved', 'partially_approved'].includes(r.status));
  const hasInitial = funds?.requests.some((r) => r.kind === 'initial' && !['rejected', 'cancelled'].includes(r.status));
  const pendingSpend = funds?.spendReports.filter((r) => ['submitted', 'needs_info'].includes(r.status)) || [];

  const openEvidence = async (reportId: string, path: string) => {
    try {
      const res = await adminFetch<{ url: string }>('/api/admin/partners/funds', { method: 'POST', body: JSON.stringify({ action: 'evidence_url', reportId, path }) });
      window.open(res.url, '_blank', 'noopener');
    } catch (err) { setError(readableError(err, 'Could not open file')); }
  };
  const whyAttributed = async (orderId: string) => {
    try {
      const res = await adminFetch<{ explanation: string[] }>(`/api/admin/partners/attribution?orderId=${orderId}`);
      setExplain(res.explanation);
    } catch (err) { setError(readableError(err, 'Could not load attribution')); }
  };

  if (error && !partner) return <p role="alert" className="mx-auto max-w-xl rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</p>;
  if (!partner || !funds) return <Loader2 className="mx-auto mt-10 h-6 w-6 animate-spin text-blue-600" aria-label="Loading" />;

  const payoutBlockers = [
    !partner.bank_verified && 'Agency bank account not verified',
    !entries.some((e) => e.status === 'approved' && !e.payout_id) && 'No approved commission waiting for payout',
  ].filter(Boolean) as string[];

  return (
    <div className="mx-auto w-full max-w-xl space-y-3.5 pb-16">
      <Link href="/admin/agencies" className="inline-flex h-10 items-center gap-1 text-sm font-semibold text-slate-600"><ChevronLeft className="h-4 w-4" />All agencies</Link>

      {/* Header */}
      <section className="space-y-3.5 rounded-[22px] bg-black p-5 text-white">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">{partner.display_name}</h1>
          <p className="text-[12.5px] text-[#BCC6B9]">{partner.code} · {partner.city || '—'}{partner.meta_business_id ? ` · Meta Business ${partner.meta_business_id}` : ''}</p>
          <p className="text-[12.5px] text-[#BCC6B9]">{partner.partner_members.map((m) => `${m.email} (${m.status})`).join(', ') || 'No login invited'}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-full bg-[#CEF993] px-2.5 py-1 text-[11px] font-bold capitalize text-[#0D0F0E]">{partner.status}</span>
          <span className="rounded-full bg-[#DBEFD2] px-2.5 py-1 text-[11px] font-bold text-[#0D0F0E]">ID {partner.verification_status}</span>
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold text-[#0D0F0E] ${partner.bank_verified ? 'bg-[#CEF993]' : 'bg-[#FFE3A3]'}`}>Bank {partner.bank_verified ? 'verified' : 'not verified'}</span>
          <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold capitalize">Funding {partner.funding_status.replace('_', ' ')}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {partner.status === 'applied' && <button type="button" className="h-11 rounded-xl bg-white px-3.5 text-[13px] font-bold text-[#0D0F0E]" onClick={() => setAction({ title: 'Approve agency', run: (_, r) => patchPartner({ status: 'approved' }, r) })}>Approve</button>}
          {partner.verification_status !== 'verified' && <button type="button" className="h-11 rounded-xl bg-white/10 px-3.5 text-[13px] font-bold" onClick={() => setAction({ title: 'Mark identity verified', description: 'Confirm you checked PAN/GST and business documents.', run: (_, r) => patchPartner({ verificationStatus: 'verified' }, r) })}>Mark ID verified</button>}
          {['approved', 'paused'].includes(partner.status) && <button type="button" className="h-11 rounded-xl bg-white/10 px-3.5 text-[13px] font-bold" onClick={() => setAction({ title: 'Activate agency', run: (_, r) => patchPartner({ status: 'active' }, r) })}>Activate</button>}
          {partner.status === 'active' && <button type="button" className="h-11 rounded-xl bg-white/10 px-3.5 text-[13px] font-bold" onClick={() => setAction({ title: 'Pause agency', run: (_, r) => patchPartner({ status: 'paused' }, r) })}>Pause</button>}
          {!['suspended', 'terminated'].includes(partner.status) && <button type="button" className="h-11 rounded-xl bg-rose-500/20 px-3.5 text-[13px] font-bold text-rose-100" onClick={() => setAction({ title: 'Suspend agency', description: 'Stops logins, attribution and funding.', run: (_, r) => patchPartner({ status: 'suspended', fundingStatus: 'paused' }, r) })}>Suspend</button>}
          <button type="button" className="h-11 rounded-xl bg-white/10 px-3.5 text-[13px] font-bold" onClick={() => setAction({
            title: 'Bank, tax and limits',
            fields: [
              { key: 'bankIfsc', label: 'IFSC', placeholder: partner.bank_ifsc || 'HDFC0001234' },
              { key: 'bankAccountLast4', label: 'Account last 4 digits', placeholder: partner.bank_account_last4 || '4821' },
              { key: 'bankVerified', label: 'Bank account verified (penny drop / cancelled cheque checked)', type: 'checkbox', initial: partner.bank_verified },
              { key: 'gstRegistered', label: 'Agency is GST-registered', type: 'checkbox', initial: partner.gst_registered },
              { key: 'gstin', label: 'GSTIN', placeholder: partner.gstin || '' },
              { key: 'maxOutstandingRupees', label: 'Max outstanding ad fund (₹, blank = program default)', type: 'number' },
              { key: 'maxCpaRupees', label: 'Max cost per sale (₹, blank = program default)', type: 'number' },
            ],
            run: (v, r) => patchPartner({
              ...(v.bankIfsc ? { bankIfsc: v.bankIfsc } : {}),
              ...(v.bankAccountLast4 ? { bankAccountLast4: v.bankAccountLast4 } : {}),
              bankVerified: Boolean(v.bankVerified),
              gstRegistered: Boolean(v.gstRegistered),
              ...(v.gstin ? { gstin: v.gstin } : {}),
              ...(v.maxOutstandingRupees !== '' && v.maxOutstandingRupees !== undefined ? { maxOutstandingFundPaise: rupeesToPaise(v.maxOutstandingRupees) } : {}),
              ...(v.maxCpaRupees !== '' && v.maxCpaRupees !== undefined ? { maxAllowedCpaPaise: rupeesToPaise(v.maxCpaRupees) } : {}),
            }, r),
          })}>Bank and tax</button>
        </div>
      </section>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      {/* KPIs */}
      <section className="grid grid-cols-4 gap-1.5">
        {[['Sales', String(funds.eligibility.snapshot.total)], ['Spend', inr(funds.summary.approvedSpendPaise)], ['CPA', funds.eligibility.cpaPaise != null ? inr(funds.eligibility.cpaPaise) : '—'], ['Open issues', String(funds.eligibility.snapshot.openIssues)]].map(([l, v]) => (
          <div key={l} className="rounded-2xl border border-slate-200 bg-white p-2.5"><div className="text-[10.5px] font-semibold text-slate-500">{l}</div><div className="text-[17px] font-semibold">{v}</div></div>
        ))}
      </section>

      {/* Ad fund */}
      <section className={`${card} space-y-3`}>
        <div className="flex items-center justify-between"><h2 className="text-[15px] font-semibold">Ad fund</h2><span className="text-sm font-bold">{inr(funds.summary.outstandingPaise)} outstanding</span></div>
        <div className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-[12.5px]">
          <Row label="Disbursed" value={inr(funds.summary.disbursedPaise)} />
          <Row label="Approved spend" value={inr(funds.summary.approvedSpendPaise)} />
          <Row label="Returned" value={inr(funds.summary.returnedPaise)} />
          <Row label="Outstanding cap" value={funds.eligibility.snapshot.maxOutstandingPaise != null ? inr(funds.eligibility.snapshot.maxOutstandingPaise) : 'none'} />
          <Row label="CPA ceiling" value={funds.eligibility.snapshot.maxAllowedCpaPaise != null ? inr(funds.eligibility.snapshot.maxAllowedCpaPaise) : 'none set'} />
        </div>
        {!hasInitial && (
          <button type="button" className={`${btnDark} w-full`} onClick={() => setAction({ title: 'Grant initial advance', description: 'Agency must be approved and ID-verified.', fields: [{ key: 'amount', label: 'Amount (₹, blank = program default)', type: 'number' }], run: (v, r) => fundAction({ action: 'grant_initial', partnerId: id, ...(v.amount ? { amountPaise: rupeesToPaise(v.amount) } : {}) }, r) })}>Grant initial advance</button>
        )}
        {openRequest && (
          <div className="space-y-2.5 rounded-2xl border-2 border-blue-600 p-3.5">
            <div className="flex items-center justify-between"><span className="text-sm font-semibold capitalize">{openRequest.kind} request · {inr(openRequest.requested_paise)}</span><span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-800">{openRequest.status === 'eligible' ? 'Eligible for review' : 'Requested'}</span></div>
            {openRequest.note && <p className="text-xs text-slate-600">“{openRequest.note}”</p>}
            {funds.eligibility.blockers.length > 0 && <ul className="list-disc pl-5 text-xs text-amber-800">{funds.eligibility.blockers.map((b) => <li key={b}>{b}</li>)}</ul>}
            <div className="grid grid-cols-3 gap-2">
              <button type="button" className={btnDark} onClick={() => setAction({ title: 'Approve tranche', run: (_, r) => fundAction({ action: 'decide', requestId: openRequest.id, decision: 'approve' }, r) })}>Approve</button>
              <button type="button" className={btnLight} onClick={() => setAction({ title: 'Partially approve', fields: [{ key: 'amount', label: 'Approved amount (₹)', type: 'number' }], run: (v, r) => fundAction({ action: 'decide', requestId: openRequest.id, decision: 'partial', approvedPaise: rupeesToPaise(v.amount) }, r) })}>Partial</button>
              <button type="button" className={btnDanger} onClick={() => setAction({ title: 'Reject request', run: (_, r) => fundAction({ action: 'decide', requestId: openRequest.id, decision: 'reject' }, r) })}>Reject</button>
            </div>
          </div>
        )}
        {approvedRequest && (
          <button type="button" className={`${btnDark} w-full`} onClick={() => setAction({ title: `Record transfer of ${inr(approvedRequest.approved_paise)}`, description: 'Send the money by NEFT/IMPS first, then record the bank reference here.', fields: [{ key: 'reference', label: 'Bank reference (UTR)' }], run: (v, r) => fundAction({ action: 'disburse', requestId: approvedRequest.id, reference: v.reference }, r) })}>Record transfer of {inr(approvedRequest.approved_paise)}</button>
        )}
        {pendingSpend.map((s) => (
          <div key={s.id} className="space-y-2 rounded-2xl border border-slate-200 p-3">
            <div className="flex justify-between text-sm"><span className="font-bold">Spend · {s.partner_campaigns?.name || 'General'}</span><span className="font-semibold">{inr(s.reported_spend_paise)}</span></div>
            <p className="text-xs text-slate-500">{shortDate(s.period_start)}–{shortDate(s.period_end)}{s.notes ? ` · ${s.notes}` : ''}</p>
            <div className="flex flex-wrap gap-1.5">{s.evidence_paths.map((p, i) => <button key={p} type="button" onClick={() => openEvidence(s.id, p)} className="flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold"><FileText className="h-3.5 w-3.5" />Evidence {i + 1}</button>)}</div>
            <div className="grid grid-cols-3 gap-2">
              <button type="button" className={btnDark} onClick={() => setAction({ title: 'Approve spend', fields: [{ key: 'amount', label: `Approved amount (₹, max ${inr(s.reported_spend_paise)})`, type: 'number' }], run: (v, r) => fundAction({ action: 'review_spend', reportId: s.id, decision: 'approve', ...(v.amount ? { approvedSpendPaise: rupeesToPaise(v.amount) } : {}) }, r) })}>Approve</button>
              <button type="button" className={btnLight} onClick={() => setAction({ title: 'Ask for more info', run: (_, r) => fundAction({ action: 'review_spend', reportId: s.id, decision: 'needs_info' }, r) })}>Ask info</button>
              <button type="button" className={btnDanger} onClick={() => setAction({ title: 'Reject spend', run: (_, r) => fundAction({ action: 'review_spend', reportId: s.id, decision: 'reject' }, r) })}>Reject</button>
            </div>
          </div>
        ))}
        <button type="button" className={`${btnLight} w-full`} onClick={() => setAction({ title: 'Record return, rollover or adjustment', fields: [{ key: 'type', label: 'Type', type: 'select', options: [['unused_returned', 'Unused amount returned'], ['rollover', 'Rollover (no balance change)'], ['adjustment', 'Adjustment (+/−)']] }, { key: 'amount', label: 'Amount (₹; negative only for adjustments)', type: 'number' }, { key: 'reference', label: 'Bank reference (if money moved)' }], run: (v, r) => fundAction({ action: 'record_entry', partnerId: id, type: v.type || 'unused_returned', amountPaise: rupeesToPaise(v.amount), reference: v.reference || null }, r) })}>Record return / rollover / adjustment</button>
      </section>

      {/* Commission */}
      <section className={`${card} space-y-3`}>
        <h2 className="text-[15px] font-semibold">Commission</h2>
        {months.length === 0 && <p className="text-sm text-slate-500">No commission yet.</p>}
        {months.map(([month, list]) => {
          const pending = list.filter((e) => e.status === 'pending');
          const total = list.filter((e) => e.status !== 'reversed').reduce((s, e) => s + e.amount_paise, 0);
          return (
            <div key={month} className="space-y-2 rounded-2xl border border-slate-200 p-3">
              <div className="flex justify-between"><span className="text-sm font-semibold">{month}</span><span className="text-sm font-semibold">{inr(total)}</span></div>
              {list.map((e) => (
                <div key={e.id} className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{e.entry_type === 'accrual' ? `Sale ${e.month_sequence ?? ''} · ${e.sales_orders?.order_no || ''}` : e.entry_type}</span>
                    <span className="text-slate-500">{pct(e.rate_bps)} · {e.status}{e.status === 'pending' && e.hold_until ? ` · hold to ${shortDate(e.hold_until)}` : ''}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className="font-bold">{inr(e.amount_paise)}</span>
                    {e.order_id && <button type="button" aria-label="Why attributed" onClick={() => whyAttributed(e.order_id!)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200"><HelpCircle className="h-4 w-4" /></button>}
                    {['pending', 'on_hold', 'disputed'].includes(e.status) && (
                      <select aria-label="Commission action" defaultValue="" onChange={(ev) => { const act = ev.target.value; ev.target.value = ''; if (act) setAction({ title: `${act[0].toUpperCase()}${act.slice(1)} commission`, run: (_, r) => adminFetch('/api/admin/partners/commissions', { method: 'POST', body: JSON.stringify({ action: act, entryId: e.id, reason: r }) }) }); }} className="h-8 rounded-lg border border-slate-200 bg-white px-1 text-xs">
                        <option value="">…</option>
                        {e.status === 'pending' && <option value="hold">Hold</option>}
                        {e.status !== 'pending' && <option value="release">Release</option>}
                        {e.status !== 'disputed' && <option value="dispute">Dispute</option>}
                        <option value="reverse">Reverse</option>
                      </select>
                    )}
                  </span>
                </div>
              ))}
              {pending.length > 0 && <button type="button" className="h-11 w-full rounded-xl border border-blue-200 bg-blue-50 text-[13px] font-bold text-blue-800" onClick={() => setAction({ title: `Approve ${month} sales past hold`, description: 'Tiers are fixed at approval. Sales still on hold are skipped.', run: (_, r) => adminFetch('/api/admin/partners/commissions', { method: 'POST', body: JSON.stringify({ action: 'approve_month', partnerId: id, month, reason: r }) }) })}>Approve sales past hold</button>}
            </div>
          );
        })}
        <button type="button" className={`${btnLight} w-full`} onClick={() => setAction({ title: 'Post commission adjustment', fields: [{ key: 'month', label: 'Month', type: 'month' }, { key: 'amount', label: 'Amount (₹, negative to deduct)', type: 'number' }], run: (v, r) => adminFetch('/api/admin/partners/commissions', { method: 'POST', body: JSON.stringify({ action: 'adjust', partnerId: id, month: v.month, amountPaise: rupeesToPaise(v.amount), reason: r }) }) })}>Post adjustment</button>
      </section>

      {/* Payouts */}
      <section className={`${card} space-y-3`}>
        <h2 className="text-[15px] font-semibold">Payouts</h2>
        {payoutBlockers.length > 0 ? (
          <ul className="list-disc rounded-xl border border-amber-200 bg-amber-50 py-2.5 pl-8 pr-3 text-[12.5px] text-amber-900">{payoutBlockers.map((b) => <li key={b}>{b}</li>)}</ul>
        ) : (
          <button type="button" className={`${btnDark} w-full`} onClick={() => setAction({
            title: 'Draft payout',
            description: 'Includes all approved, unpaid commission up to the chosen month (net of reversals). Tax rates come from program settings set by your CA.',
            fields: [{ key: 'periodMonth', label: 'Up to month', type: 'month' }, { key: 'tdsApplies', label: 'TDS applies (per your CA)', type: 'checkbox' }, { key: 'gstInvoiceReceived', label: 'Valid GST invoice received from agency', type: 'checkbox' }, { key: 'gstInvoiceRef', label: 'GST invoice number' }],
            run: (v, r) => adminFetch('/api/admin/partners/payouts', { method: 'POST', body: JSON.stringify({ partnerId: id, periodMonth: v.periodMonth, tdsApplies: Boolean(v.tdsApplies), gstInvoiceReceived: Boolean(v.gstInvoiceReceived), gstInvoiceRef: v.gstInvoiceRef || null, reason: r }) }),
          })}>Draft payout</button>
        )}
        {payouts.map((p) => (
          <div key={p.id} className="space-y-1.5 rounded-2xl border border-slate-200 p-3 text-[12.5px]">
            <div className="flex justify-between font-bold"><span>{p.period_month}</span><span className="capitalize">{p.status}</span></div>
            <Row label="Gross" value={inr(p.gross_commission_paise)} />
            <Row label="+ GST on commission" value={inr(p.gst_on_commission_paise)} />
            <Row label="− TDS" value={inr(p.tds_paise)} />
            <Row label="Net" value={inr(p.net_payout_paise)} bold />
            {p.tax_snapshot?.warnings?.length ? <p className="text-xs text-amber-800">{p.tax_snapshot.warnings.join(' · ')}</p> : null}
            {p.status === 'paid' && <p className="text-xs text-slate-500">{p.method} ref {p.bank_reference}</p>}
            <div className="flex flex-wrap gap-2 pt-1">
              {p.status === 'draft' && <button type="button" className={btnDark} onClick={() => setAction({ title: 'Approve payout', run: (_, r) => adminFetch('/api/admin/partners/payouts', { method: 'PATCH', body: JSON.stringify({ payoutId: p.id, action: 'approve', reason: r }) }) })}>Approve</button>}
              {p.status === 'approved' && <button type="button" className={btnDark} onClick={() => setAction({ title: 'Mark payout paid', description: 'Send the bank transfer first.', fields: [{ key: 'method', label: 'Method', type: 'select', options: [['IMPS', 'IMPS'], ['NEFT', 'NEFT']] }, { key: 'bankReference', label: 'Bank reference (UTR)' }], run: (v, r) => adminFetch('/api/admin/partners/payouts', { method: 'PATCH', body: JSON.stringify({ payoutId: p.id, action: 'mark_paid', method: v.method || 'IMPS', bankReference: v.bankReference, reason: r }) }) })}>Mark paid</button>}
              {p.status === 'approved' && <button type="button" className={btnLight} onClick={() => setAction({ title: 'Mark transfer failed', run: (_, r) => adminFetch('/api/admin/partners/payouts', { method: 'PATCH', body: JSON.stringify({ payoutId: p.id, action: 'mark_failed', reason: r }) }) })}>Failed</button>}
              {['draft', 'approved'].includes(p.status) && <button type="button" className={btnDanger} onClick={() => setAction({ title: 'Cancel payout', run: (_, r) => adminFetch('/api/admin/partners/payouts', { method: 'PATCH', body: JSON.stringify({ payoutId: p.id, action: 'cancel', reason: r }) }) })}>Cancel</button>}
              {p.tds_certificate_status === 'pending' && <button type="button" className={btnLight} onClick={() => setAction({ title: 'TDS certificate issued', run: (_, r) => adminFetch('/api/admin/partners/payouts', { method: 'PATCH', body: JSON.stringify({ payoutId: p.id, action: 'tds_certificate_issued', reason: r }) }) })}>TDS cert issued</button>}
            </div>
          </div>
        ))}
      </section>

      {action && <ActionDialog action={action} onClose={() => setAction(null)} onDone={(msg) => { setAction(null); setNotice(msg); setError(null); load(); }} />}
      {explain && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 sm:items-center" role="dialog" aria-modal="true" aria-label="Why attributed">
          <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold">Why this order is attributed</h2><button type="button" aria-label="Close" onClick={() => setExplain(null)} className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200"><X className="h-4 w-4" /></button></div>
            <ol className="space-y-2.5 text-sm text-slate-700">{explain.map((line, i) => <li key={i} className="rounded-xl bg-slate-50 p-3">{line}</li>)}</ol>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return <div className={`flex justify-between ${bold ? 'font-bold' : ''}`}><span className={bold ? '' : 'text-slate-500'}>{label}</span><span className="font-semibold">{value}</span></div>;
}

/* Every privileged action requires a written reason (sent to the server and audited). */
function ActionDialog({ action, onClose, onDone }: { action: PendingAction; onClose: () => void; onDone: (msg: string) => void }) {
  const [values, setValues] = useState<Record<string, string | boolean>>(() =>
    Object.fromEntries((action.fields || []).filter((f) => f.initial !== undefined).map((f) => [f.key, f.initial as string | boolean])));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 5) { setError('Write a reason (at least 5 characters). It is saved in the audit log.'); return; }
    setBusy(true); setError(null);
    try {
      await action.run(values, reason.trim());
      onDone(`${action.title}: done`);
    } catch (err) { setError(readableError(err, 'Action failed')); setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 sm:items-center" role="dialog" aria-modal="true" aria-label={action.title}>
      <form onSubmit={submit} noValidate className="max-h-[90vh] w-full max-w-md space-y-3.5 overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(env(safe-area-inset-bottom),20px)] sm:rounded-3xl">
        <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">{action.title}</h2><button type="button" aria-label="Close" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200"><X className="h-4 w-4" /></button></div>
        {action.description && <p className="text-sm text-slate-600">{action.description}</p>}
        {action.fields?.map((f) => f.type === 'checkbox' ? (
          <label key={f.key} className="flex min-h-11 items-center gap-3 text-sm font-semibold text-slate-700"><input type="checkbox" checked={Boolean(values[f.key])} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.checked }))} className="h-5 w-5" />{f.label}</label>
        ) : f.type === 'select' ? (
          <label key={f.key} className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700">{f.label}
            <select value={String(values[f.key] ?? f.options?.[0]?.[0] ?? '')} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} className={input}>{f.options?.map(([val, lab]) => <option key={val} value={val}>{lab}</option>)}</select>
          </label>
        ) : (
          <label key={f.key} className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700">{f.label}
            <input type={f.type === 'month' ? 'month' : 'text'} inputMode={f.type === 'number' ? 'decimal' : undefined} placeholder={f.placeholder} value={String(values[f.key] ?? '')} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} className={input} />
          </label>
        ))}
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700">Reason (required, saved to audit log)
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} className="h-20 resize-none rounded-xl border border-slate-200 p-3 text-[15px] outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" />
        </label>
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        <button type="submit" disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-bold text-white disabled:opacity-70">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Confirm</button>
      </form>
    </div>
  );
}
