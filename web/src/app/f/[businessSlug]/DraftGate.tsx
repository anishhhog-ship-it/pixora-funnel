'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase/client';
import { ArrowUpRight, PixoraMark } from '@/components/brand/PixoraBrand';
import UnlockFunnelClient from './UnlockFunnelClient';

interface DraftGateProps {
  children: ReactNode;
  slug: string;
  businessId: string;
  businessName: string;
  plans: Array<{ slug: 'lifetime_software' | 'lifetime_software_nfc'; name: string; note: string; priceInr: number }>;
}

type Viewer = 'checking' | 'owner' | 'visitor';

/**
 * Free preview: the page is not live until the owner pays once.
 * The signed-in owner (or a team member or admin) sees the real page with a
 * preview bar and a Go live button. Everyone else sees "not live yet".
 */
export default function DraftGate({ children, slug, businessId, businessName, plans }: DraftGateProps) {
  const [viewer, setViewer] = useState<Viewer>('checking');
  const [showPay, setShowPay] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) {
          if (active) setViewer('visitor');
          return;
        }
        const res = await fetch(`/api/funnel/preview-access?slug=${encodeURIComponent(slug)}`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: 'no-store',
        });
        const json = await res.json().catch(() => ({ owner: false }));
        if (active) setViewer(json.owner ? 'owner' : 'visitor');
      } catch {
        if (active) setViewer('visitor');
      }
    })();
    return () => { active = false; };
  }, [slug]);

  if (viewer === 'checking') {
    return (
      <main className="pxb my-auto flex w-full justify-center py-24" role="status" aria-live="polite">
        <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-[#DBEFD2] border-t-[#008044]" aria-hidden="true" />
        <span className="sr-only">Loading…</span>
      </main>
    );
  }

  if (viewer === 'visitor') {
    return (
      <main className="pxb my-auto w-full py-6">
        <div className="flex flex-col items-center gap-3 rounded-[28px] border border-[#ECEEEA] bg-white px-6 py-10 text-center shadow-[0_30px_60px_-36px_rgba(0,40,20,.35)]">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#F4FEE7] text-[#008044]" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
          </span>
          <h1 className="m-0 mt-1 text-[24px] font-semibold leading-tight tracking-[-0.03em]">{businessName}</h1>
          <p className="m-0 text-[17px] font-medium text-[#050806]">This review page isn&apos;t live yet.</p>
          <p className="m-0 max-w-[280px] text-[14.5px] leading-relaxed text-[#5E625F]">Please check back soon. Thank you for visiting.</p>
        </div>
        <p className="mt-5 text-center text-[13px] text-[#6B6F6C]">
          Are you the owner? <Link href={`/login?redirect=${encodeURIComponent(`/f/${slug}`)}`} className="font-semibold !text-[#008044]">Log in to preview your page</Link>
        </p>
        <p className="mt-6 flex items-center justify-center gap-1.5 text-[11.5px] text-[#6B6F6C]"><PixoraMark size={16} sparkle={false} />Powered by Pixora Funnel</p>
      </main>
    );
  }

  return (
    <>
      <div className="pxb fixed inset-x-0 top-0 z-50 border-b border-white/10 bg-[#0B0D0C]/95 px-4 py-2.5 text-white backdrop-blur" role="region" aria-label="Preview">
        <div className="mx-auto flex max-w-md items-center gap-3">
          <span className="flex min-w-0 flex-1 flex-col">
            <b className="text-[13px] font-semibold">Preview · not live yet</b>
            <small className="truncate text-[11.5px] text-[#A7B3AB]">Customers see &ldquo;not live yet&rdquo; until you go live.</small>
          </span>
          <button type="button" onClick={() => setShowPay(true)} className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#CEF993] py-1.5 pl-3.5 pr-1.5 text-[13px] font-semibold text-black">
            Go live<span className="grid h-7 w-7 place-items-center rounded-lg bg-black text-[#CEF993]"><ArrowUpRight size={13} /></span>
          </button>
        </div>
      </div>
      <div className="h-14" aria-hidden="true" />
      {children}

      {showPay ? (
        <div className="pxb fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-3 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="go-live-h">
          <div className="w-full max-w-md rounded-[28px] bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 id="go-live-h" className="m-0 text-[20px] font-semibold tracking-[-0.03em]">Go live with {businessName}</h2>
                <p className="m-0 mt-1 text-[13.5px] text-[#5E625F]">Pay once. Your link and QR stay the same.</p>
              </div>
              <button type="button" onClick={() => setShowPay(false)} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F6F7F5] text-[#3A3F3B]">✕</button>
            </div>
            <UnlockFunnelClient businessId={businessId} businessName={businessName} plans={plans} />
            <p className="m-0 mt-3 text-center text-[12px] text-[#6B6F6C]">Secured by Cashfree · UPI, cards, net banking</p>
          </div>
        </div>
      ) : null}
    </>
  );
}
