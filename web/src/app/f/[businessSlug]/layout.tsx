import type { Metadata } from 'next';
import { getPublicFunnelResolution } from '@/services/publicFunnelResolver';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Check, ChevronRight, MessageCircle, ShieldCheck } from 'lucide-react';
import { PixoraMark } from '@/components/brand/PixoraBrand';
import { getPublicPlans } from '@/services/publicSiteService';
import UnlockFunnelClient from './UnlockFunnelClient';
import DraftGate from './DraftGate';

const FALLBACK_TITLE = 'Pixora Funnel';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ businessSlug: string }>;
}): Promise<Metadata> {
  const { businessSlug } = await params;
  // The business name is tenant data, so resolve it at request time rather
  // than allowing a shared/prerendered title to appear for another funnel.
  await connection();
  const { business } = await getPublicFunnelResolution(businessSlug);
  const businessName = business?.name?.trim();

  if (!businessName) {
    return { title: FALLBACK_TITLE };
  }

  return {
    title: businessName,
    description: `Share your experience with ${businessName}.`,
    openGraph: {
      title: businessName,
      description: `Share your experience with ${businessName}.`,
    },
  };
}

export default async function FunnelLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ businessSlug: string }>;
}) {
  const { businessSlug } = await params;
  // Expiry is evaluated against the current request time. Do not let a
  // prerendered funnel keep an unpaid demo alive beyond its server expiry.
  await connection();
  const resolution = await getPublicFunnelResolution(businessSlug);
  const business = resolution.business;
  if (!business) {
    notFound();
  }

  // The resolver reads both sales_demos.expires_at and the canonical business
  // entitlement on every server request. Paid lifetime rows bypass both clocks.
  const isDraft = resolution.lockReason === 'draft';
  const isExpired = resolution.isLocked && !isDraft;
  const plans = resolution.isLocked ? await getPublicPlans() : null;
  const planChoices = plans ? [
    { slug: 'lifetime_software_nfc' as const, name: 'Lifetime + NFC card', note: 'Card delivered to your door', priceInr: plans.lifetime_software_nfc.priceInr },
    { slug: 'lifetime_software' as const, name: 'Lifetime software', note: 'QR review page, no card', priceInr: plans.lifetime_software.priceInr },
  ] : [];

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-white text-slate-900 font-sans selection:bg-[#CEF993] selection:text-black">
      {/* ── Soft Ambient Background Gradients (Subtle Light Blue & Mint Green) ── */}
      <div 
        className="fixed inset-0 pointer-events-none z-0 overflow-hidden" 
        aria-hidden="true"
      >
        {/* Soft light-blue ambient bloom top right */}
        <div 
          className="absolute -top-24 -right-24 h-96 w-96 rounded-full blur-3xl opacity-60"
          style={{
            background: 'radial-gradient(circle, rgba(206, 249, 147, 0.45) 0%, rgba(244, 254, 231, 0.2) 70%, transparent 100%)'
          }}
        />
        {/* Soft mint-green ambient bloom mid-left */}
        <div 
          className="absolute top-1/3 -left-28 h-96 w-96 rounded-full blur-3xl opacity-50"
          style={{
            background: 'radial-gradient(circle, rgba(167, 243, 208, 0.45) 0%, rgba(209, 250, 229, 0.15) 70%, transparent 100%)'
          }}
        />
        {/* Soft light-blue / ice ambient bloom bottom right */}
        <div 
          className="absolute -bottom-24 -right-16 h-80 w-80 rounded-full blur-3xl opacity-45"
          style={{
            background: 'radial-gradient(circle, rgba(167, 243, 208, 0.35) 0%, rgba(240, 253, 244, 0.1) 70%, transparent 100%)'
          }}
        />
      </div>

      {/* ── Main Funnel Container (Mobile-first, centered) ── */}
      <div className="relative z-10 mx-auto flex w-full max-w-md min-h-screen flex-col px-4 py-4 sm:px-6 sm:py-6">
        {isDraft ? (
          <DraftGate slug={businessSlug} businessId={business.id || businessSlug} businessName={business.name || 'This business'} plans={planChoices}>
            {children}
          </DraftGate>
        ) : isExpired && plans ? (
          <main className="pxb my-auto w-full py-4">
            <div style={{ background: '#fff', border: '1px solid #ECEEEA', borderRadius: 28, padding: '28px 20px 22px', textAlign: 'center', boxShadow: '0 30px 60px -36px rgba(0,40,20,.35)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
              <span className="pxb-orb" style={{ width: 60, height: 60 }} aria-hidden="true">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></svg>
              </span>
              <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: '.12em', textTransform: 'uppercase', color: '#004325', background: '#F4FEE7', border: '1px solid #DBEFD2', padding: '5px 11px', borderRadius: 999 }}>Paused</span>
              <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600, letterSpacing: '-.03em', lineHeight: 1.15 }}>{business.name}&apos;s review page is paused</h1>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: '#5E625F' }}>Pay once to go live again. Your link, QR code and settings stay exactly the same.</p>
              <div style={{ width: '100%', marginTop: 6 }}>
                <UnlockFunnelClient
                  businessId={business.id || businessSlug}
                  businessName={business.name || 'Your business'}
                  plans={planChoices}
                />
              </div>
              <p style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#6B6F6C' }}>
                <ShieldCheck className="h-3.5 w-3.5 text-[#008044]" aria-hidden="true" />
                Secured by Cashfree · UPI, cards, net banking
              </p>
              <div style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {['Goes live instantly', 'No monthly fee', 'Same QR and link', 'Lifetime access'].map((item) => (
                  <span key={item} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#3A3F3B', background: '#F7F8F5', borderRadius: 10, padding: '9px 10px', textAlign: 'left' }}>
                    <Check className="h-3.5 w-3.5 shrink-0 text-[#008044]" aria-hidden="true" />{item}
                  </span>
                ))}
              </div>
            </div>

            <a
              href={`https://wa.me/919257378047?text=${encodeURIComponent(`Hi Pixora, I need help with the review page for ${business.name}.`)}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 12, background: '#fff', border: '1px solid #ECEEEA', borderRadius: 18, padding: '14px 16px', textDecoration: 'none', color: '#000' }}
            >
              <span style={{ width: 40, height: 40, borderRadius: 12, background: '#F4FEE7', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <MessageCircle className="h-5 w-5 text-[#008044]" aria-hidden="true" />
              </span>
              <span style={{ flex: 1, textAlign: 'left' }}>
                <span style={{ display: 'block', fontSize: 14.5, fontWeight: 600 }}>Need help paying?</span>
                <span style={{ display: 'block', fontSize: 12.5, color: '#6B6F6C' }}>Chat with us on WhatsApp · +91 92573 78047</span>
              </span>
              <ChevronRight className="h-4 w-4 text-[#6B6F6C]" aria-hidden="true" />
            </a>

            <p style={{ margin: '14px 8px 0', textAlign: 'center', fontSize: 12, lineHeight: 1.5, color: '#6B6F6C' }}>
              Visiting as a customer? This review page will be back soon. Thank you for your patience.
            </p>
            <p style={{ margin: '10px 0 0', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6, fontSize: 11.5, color: '#6B6F6C' }}>
              <PixoraMark size={16} sparkle={false} /> Powered by Pixora Funnel
            </p>
          </main>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
