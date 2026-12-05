'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowUpRight, PixoraLogo } from '@/components/brand/PixoraBrand';
import { supabase } from '@/lib/supabase/client';
import { pixelTrack } from '@/lib/metaPixel';

type ViewState = 'checking' | 'paid' | 'pending' | 'failed' | 'signed_out' | 'error';

interface StatusResponse {
  success: boolean;
  state?: 'paid' | 'pending' | 'failed' | 'not_found';
  reason?: string;
  planName?: string | null;
  business?: { slug: string; name: string } | null;
  amountPaise?: number;
  error?: string;
}

const POLL_MS = 3000;
const MAX_POLLS = 20;

function PaymentReturnContent() {
  const params = useSearchParams();
  const orderId = params.get('order_id') || '';
  const [view, setView] = useState<ViewState>(orderId ? 'checking' : 'failed');
  const [info, setInfo] = useState<StatusResponse | null>(null);
  const [pollCount, setPollCount] = useState(0);

  const check = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
      setView('signed_out');
      return;
    }
    try {
      const res = await fetch(`/api/payments/cashfree/status?orderId=${encodeURIComponent(orderId)}`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: 'no-store',
      });
      const json: StatusResponse = await res.json().catch(() => ({ success: false }));
      setInfo(json);
      if (!json.success) {
        setView('error');
        return;
      }
      if (json.state === 'paid') {
        setView('paid');
        // Same event id as the server's Conversions API event, so Meta counts one purchase.
        try {
          if (!sessionStorage.getItem(`px_purchase_${orderId}`)) {
            sessionStorage.setItem(`px_purchase_${orderId}`, '1');
            pixelTrack('Purchase', { currency: 'INR', value: Math.round(Number(json.amountPaise || 0)) / 100 }, `purchase:${orderId}`);
          }
        } catch { /* storage blocked */ }
      }
      else if (json.state === 'failed' || json.state === 'not_found') setView('failed');
      else setView('pending');
    } catch {
      setView('error');
    }
  }, [orderId]);

  useEffect(() => {
    // Fetching from the server on mount; state is only set after the await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (orderId) check();
  }, [orderId, check]);

  useEffect(() => {
    if (view !== 'pending' || pollCount >= MAX_POLLS) return;
    const t = setTimeout(() => {
      setPollCount((n) => n + 1);
      check();
    }, POLL_MS);
    return () => clearTimeout(t);
  }, [view, check, info, pollCount]);

  const businessName = info?.business?.name || 'your business';

  const icon = { checking: null, paid: '✓', pending: '…', failed: '!', signed_out: null, error: '…' }[view];
  const cta = (href: string, label: string) => (
    <Link href={href} className="pxo-cta"><span>{label}</span><span className="pxb-chip"><ArrowUpRight size={18} /></span></Link>
  );

  return (
    <div className="pxb pxo">
      <header className="pxo-top"><div className="pxo-top-in"><Link href="/" aria-label="Pixora Funnel home"><PixoraLogo size={32} /></Link></div></header>
      <main className="pxo-main" data-solo="1">
        <section className="pxo-form pxo-done" aria-live="polite">
          {view === 'checking' ? (
            <div className="pxo-load" style={{ minHeight: 120 }}><i className="pxo-spin" aria-hidden="true" /></div>
          ) : icon && (
            <span className="pxo-ok" data-tone={view} style={view === 'failed' ? { background: '#ffe2de', color: '#a1281a' } : view === 'pending' || view === 'error' ? { background: '#fff1c7', color: '#7a5200' } : undefined}>
              <b style={{ fontSize: 28, fontWeight: 700 }}>{icon}</b>
            </span>
          )}

          {view === 'checking' && (
            <>
              <h1 className="pxo-h1">Confirming your payment…</h1>
              <p className="pxo-lead">This takes a few seconds. Please don&apos;t close this page.</p>
            </>
          )}

          {view === 'paid' && (
            <>
              <h1 className="pxo-h1" style={{ marginTop: 18 }}>You&apos;re live!</h1>
              <p className="pxo-lead">{info?.planName ? `${info.planName} is active. ` : ''}{businessName}&apos;s review page is now open to customers, for life.</p>
              <div className="pxo-acts">
                {cta('/dashboard', 'Go to dashboard')}
                {info?.business?.slug && <Link href={`/f/${info.business.slug}`} className="pxo-2nd">View my review page</Link>}
              </div>
            </>
          )}

          {view === 'pending' && (
            <>
              <h1 className="pxo-h1" style={{ marginTop: 18 }}>Waiting for your bank</h1>
              <p className="pxo-lead">
                {pollCount >= MAX_POLLS
                  ? 'Your bank hasn’t confirmed yet. If money was debited, your page goes live automatically once it does. You can close this page.'
                  : 'We’re checking with the payment gateway. This page updates by itself.'}
              </p>
              <div className="pxo-acts">
                <button type="button" className="pxo-2nd" onClick={() => { setPollCount(0); setView('checking'); check(); }}>Check again</button>
              </div>
            </>
          )}

          {view === 'failed' && (
            <>
              <h1 className="pxo-h1" style={{ marginTop: 18 }}>Payment not completed</h1>
              <p className="pxo-lead">No money was taken for this attempt, or your bank will return it. You can try again from your dashboard.</p>
              <div className="pxo-acts">{cta('/dashboard', 'Back to dashboard')}</div>
            </>
          )}

          {view === 'signed_out' && (
            <>
              <h1 className="pxo-h1">Log in to see your payment</h1>
              <p className="pxo-lead">Your payment is safe. Log in with your business account to confirm it.</p>
              <div className="pxo-acts">{cta(`/login?redirect=${encodeURIComponent(`/payment/return?order_id=${orderId}`)}`, 'Log in')}</div>
            </>
          )}

          {view === 'error' && (
            <>
              <h1 className="pxo-h1" style={{ marginTop: 18 }}>We couldn&apos;t confirm yet</h1>
              <p className="pxo-lead">{info?.error || 'Please check again in a moment.'} If money was debited, your page goes live automatically.</p>
              <div className="pxo-acts">
                <button type="button" className="pxo-cta" onClick={() => { setView('checking'); check(); }}><span>Check again</span><span className="pxb-chip"><ArrowUpRight size={18} /></span></button>
              </div>
            </>
          )}

          <p className="pxo-note">Order {orderId || '—'} · Payments secured by Cashfree</p>
        </section>
      </main>
    </div>
  );
}

export default function PaymentReturnPage() {
  return (
    <Suspense fallback={<div className="pxb pxo"><div className="pxo-load"><i className="pxo-spin" aria-hidden="true" /></div></div>}>
      <PaymentReturnContent />
    </Suspense>
  );
}
