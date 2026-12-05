'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, ExternalLink, Loader2 } from 'lucide-react';
import { adminFetch } from '@/lib/adminClient';
import { readableError } from '@/lib/readableError';

interface Numbers {
  liveFunnels: number;
  reviewsDelivered: number;
  rankedFirstCount: number | null;
  rankedFirstSearch: string | null;
  rankedFirstCheckedOn: string | null;
  updatedAt: string | null;
}

interface FormState {
  liveFunnels: string;
  reviewsDelivered: string;
  rankedFirstCount: string;
  rankedFirstSearch: string;
  rankedFirstCheckedOn: string;
  reason: string;
}

const input = 'h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-[15px] outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100';
const label = 'mb-1.5 block text-sm font-semibold text-slate-800';
const hint = 'mt-1 text-xs text-slate-500';

function toForm(n: Numbers): FormState {
  return {
    liveFunnels: String(n.liveFunnels ?? 0),
    reviewsDelivered: String(n.reviewsDelivered ?? 0),
    rankedFirstCount: n.rankedFirstCount ? String(n.rankedFirstCount) : '',
    rankedFirstSearch: n.rankedFirstSearch ?? '',
    rankedFirstCheckedOn: n.rankedFirstCheckedOn ?? '',
    reason: '',
  };
}

export default function AdminPublicNumbersPage() {
  const [form, setForm] = useState<FormState | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    adminFetch<{ numbers: Numbers }>('/api/admin/public-numbers')
      .then((data) => {
        if (!active) return;
        setForm(toForm(data.numbers));
        setUpdatedAt(data.numbers.updatedAt);
      })
      .catch((err) => { if (active) setLoadError(readableError(err, 'Could not load the numbers.')); });
    return () => { active = false; };
  }, []);

  const set = (key: keyof FormState) => (e: { target: { value: string } }) => {
    setSaved(false);
    setForm((f) => (f ? { ...f, [key]: e.target.value } : f));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      const data = await adminFetch<{ numbers: Numbers }>('/api/admin/public-numbers', {
        method: 'PUT',
        body: JSON.stringify({
          liveFunnels: form.liveFunnels,
          reviewsDelivered: form.reviewsDelivered,
          rankedFirstCount: form.rankedFirstCount || null,
          rankedFirstSearch: form.rankedFirstSearch || null,
          rankedFirstCheckedOn: form.rankedFirstCheckedOn || null,
          reason: form.reason,
        }),
      });
      setForm(toForm(data.numbers));
      setUpdatedAt(data.numbers.updatedAt);
      setSaved(true);
    } catch (err) {
      setSaveError(readableError(err, 'Could not save the numbers.'));
    } finally {
      setSaving(false);
    }
  };

  const clearRanking = () => {
    setSaved(false);
    setForm((f) => (f ? { ...f, rankedFirstCount: '', rankedFirstSearch: '', rankedFirstCheckedOn: '' } : f));
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Home page numbers</h1>
          <p className="text-sm text-slate-500">The &ldquo;Live numbers&rdquo; section on the public home page. Only enter numbers you can prove.</p>
        </div>
        <a href="/#stats-h" target="_blank" rel="noopener noreferrer" className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700">
          View on site <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>

      {loadError && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{loadError}</p>}
      {!form && !loadError && (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-emerald-700" aria-label="Loading" /></div>
      )}

      {form && (
        <form onSubmit={onSubmit} className="space-y-4">
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">Headline numbers</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="pn-funnels" className={label}>Review pages created</label>
                <input id="pn-funnels" className={input} inputMode="numeric" value={form.liveFunnels} onChange={set('liveFunnels')} required />
                <p className={hint}>Shown as &ldquo;{Number(form.liveFunnels.replace(/,/g, '')) || 0}+&rdquo;. Set 0 to hide.</p>
              </div>
              <div>
                <label htmlFor="pn-reviews" className={label}>Customers sent to Google</label>
                <input id="pn-reviews" className={input} inputMode="numeric" value={form.reviewsDelivered} onChange={set('reviewsDelivered')} required />
                <p className={hint}>Customers who tapped through to a Google review box. Set 0 to hide.</p>
              </div>
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Businesses ranked #1 locally</h2>
                <p className="text-sm text-slate-500">Shown only when all three are filled. The site prints the search and date as a footnote.</p>
              </div>
              {(form.rankedFirstCount || form.rankedFirstSearch || form.rankedFirstCheckedOn) && (
                <button type="button" onClick={clearRanking} className="h-9 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100">Clear and hide</button>
              )}
            </div>
            <div>
              <label htmlFor="pn-ranked" className={label}>How many businesses</label>
              <input id="pn-ranked" className={input} inputMode="numeric" value={form.rankedFirstCount} onChange={set('rankedFirstCount')} placeholder="e.g. 40" />
            </div>
            <div>
              <label htmlFor="pn-search" className={label}>Google search it was checked for</label>
              <input id="pn-search" className={input} value={form.rankedFirstSearch} onChange={set('rankedFirstSearch')} placeholder="e.g. their main category + city on Google Maps" maxLength={200} />
              <p className={hint}>Footnote reads: &ldquo;Based on Google Maps rank checks for <em>{form.rankedFirstSearch || '…'}</em>, last checked <em>{form.rankedFirstCheckedOn || '…'}</em>.&rdquo;</p>
            </div>
            <div>
              <label htmlFor="pn-date" className={label}>Date you last checked</label>
              <input id="pn-date" type="date" className={input} value={form.rankedFirstCheckedOn} onChange={set('rankedFirstCheckedOn')} />
            </div>
          </section>

          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
            <label htmlFor="pn-reason" className={label}>Reason for this change (required)</label>
            <textarea id="pn-reason" className="min-h-[88px] w-full rounded-xl border border-slate-200 bg-white p-3 text-[15px] outline-none focus:border-emerald-700 focus:ring-4 focus:ring-emerald-100" value={form.reason} onChange={set('reason')} placeholder="Where these numbers come from, e.g. December rank-check sheet" required minLength={5} maxLength={1000} />
            <p className={hint}>Saved in the audit log with the old and new values. Only a super admin can save.</p>
            {saveError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{saveError}</p>}
            {saved && <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 className="h-4 w-4" aria-hidden="true" />Saved. The home page shows the new numbers now.</p>}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500">{updatedAt ? `Last updated ${new Date(updatedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}</span>
              <button type="submit" disabled={saving} className="flex h-12 items-center gap-2 rounded-xl bg-black px-6 text-sm font-semibold text-white disabled:opacity-60">
                {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}Save numbers
              </button>
            </div>
          </section>
        </form>
      )}
    </div>
  );
}
