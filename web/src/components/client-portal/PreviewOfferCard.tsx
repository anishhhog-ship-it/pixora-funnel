'use client';

import { FormEvent, useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { WhatsAppIcon } from '@/components/brand/PixoraBrand';
import { Business } from '@/types';
import { PortalCard } from './PortalUI';

/**
 * Free preview only: asks the owner for their WhatsApp number so Pixora can
 * send the go-live offer. Hidden once the number is saved or the page is live.
 */
export default function PreviewOfferCard({ business }: { business: Business | null }) {
  const businessId = business?.businessId || business?.id || '';
  const isDraft = business?.planStatus === 'draft';
  const [state, setState] = useState<'loading' | 'ask' | 'saved' | 'hidden'>('loading');
  const [number, setNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isDraft || !businessId) return;
    let cancelled = false;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await fetch(`/api/preview/whatsapp?businessId=${encodeURIComponent(businessId)}`, { headers: { Authorization: `Bearer ${session.access_token}` } }).catch(() => null);
      const json = res ? await res.json().catch(() => null) : null;
      if (cancelled) return;
      if (!json?.success) return setState('hidden');
      if (json.saved) return setState('hidden');
      if (json.suggestion) setNumber(json.suggestion);
      setState('ask');
    })();
    return () => { cancelled = true; };
  }, [isDraft, businessId]);

  if (!isDraft || state === 'loading' || state === 'hidden') return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const digits = number.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, '');
    if (!/^[6-9]\d{9}$/.test(digits)) return setError('Enter a valid 10-digit WhatsApp number.');
    setBusy(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/preview/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
        body: JSON.stringify({ businessId, whatsapp: digits }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error(json?.error || 'Could not save your number. Please try again.');
      setState('saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your number. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (state === 'saved') {
    return (
      <PortalCard className="p-4 sm:p-5" aria-live="polite">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-slate-950">Done. We&rsquo;ll WhatsApp you soon.</h2>
            <p className="mt-0.5 text-xs text-slate-500">Look out for a message from Pixora with your go-live offer.</p>
          </div>
        </div>
      </PortalCard>
    );
  }

  return (
    <PortalCard className="p-4 sm:p-5" aria-labelledby="preview-offer-title">
      <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: '#E4F8EC', color: '#0B7A3B' }}><WhatsAppIcon size={20} /></div>
          <div className="min-w-0">
            <h2 id="preview-offer-title" className="text-sm font-semibold text-slate-950">Get your go-live offer on WhatsApp</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">Share your WhatsApp number. We&rsquo;ll send today&rsquo;s offer and help you go live.</p>
          </div>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <label className="flex h-11 min-w-0 flex-1 items-center rounded-xl border border-slate-200 bg-white px-3 focus-within:border-slate-900 sm:w-52 sm:flex-none">
            <span className="mr-2 text-sm text-slate-500">+91</span>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              maxLength={14}
              placeholder="98765 43210"
              aria-label="WhatsApp number"
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-base text-slate-950 outline-none"
            />
          </label>
          <button type="submit" disabled={busy} className="h-11 shrink-0 rounded-xl px-4 text-sm font-semibold disabled:opacity-60" style={{ background: '#000', color: '#CEF993' }}>
            {busy ? 'Saving…' : 'Send offer'}
          </button>
        </div>
      </form>
      {error && <p className="mt-2 text-xs font-medium text-red-700" role="alert">{error}</p>}
      <p className="mt-2 text-[12px] text-slate-400">We only message you about your Pixora page. Reply STOP to stop.</p>
    </PortalCard>
  );
}
