'use client';

import { useState } from 'react';
import PaymentGatewayModal from '@/components/payment/CashfreeCheckoutModal';
import { ArrowUpRight } from '@/components/brand/PixoraBrand';

interface UnlockPlan {
  slug: 'lifetime_software' | 'lifetime_software_nfc';
  name: string;
  note: string;
  priceInr: number;
}

interface UnlockFunnelClientProps {
  businessId?: string;
  businessName?: string;
  plans: UnlockPlan[];
}

export default function UnlockFunnelClient({ businessId, businessName, plans }: UnlockFunnelClientProps) {
  const [selected, setSelected] = useState<UnlockPlan['slug']>(plans[0]?.slug ?? 'lifetime_software_nfc');
  const [showGatewayModal, setShowGatewayModal] = useState(false);
  const plan = plans.find((p) => p.slug === selected) ?? plans[0];
  if (!plan) return null;

  return (
    <>
      <fieldset style={{ border: 0, margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <legend style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Choose a plan</legend>
        {plans.map((p) => {
          const active = p.slug === selected;
          return (
            <label
              key={p.slug}
              style={{
                display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderRadius: 16, cursor: 'pointer', textAlign: 'left',
                border: active ? '2px solid var(--pxb-em)' : '1px solid #DEE3DA', background: active ? 'var(--pxb-tint)' : '#fff',
              }}
            >
              <input
                type="radio"
                name="unlock-plan"
                value={p.slug}
                checked={active}
                onChange={() => setSelected(p.slug)}
                style={{ width: 20, height: 20, accentColor: '#008044', margin: 0, flexShrink: 0 }}
              />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>{p.name}</span>
                <span style={{ display: 'block', fontSize: 12.5, color: 'var(--pxb-mu)' }}>{p.note}</span>
              </span>
              <span style={{ fontSize: 17, fontWeight: 600, letterSpacing: '-.02em' }}>₹{p.priceInr.toLocaleString('en-IN')}</span>
            </label>
          );
        })}
      </fieldset>

      <button
        type="button"
        onClick={() => setShowGatewayModal(true)}
        className="pxb-btn pxb-btn-k"
        style={{ width: '100%', justifyContent: 'space-between', border: 0, cursor: 'pointer', fontFamily: 'inherit', marginTop: 14 }}
      >
        Pay ₹{plan.priceInr.toLocaleString('en-IN')} and go live
        <span className="pxb-chip"><ArrowUpRight /></span>
      </button>

      <PaymentGatewayModal
        isOpen={showGatewayModal}
        onClose={() => setShowGatewayModal(false)}
        planId={plan.slug}
        planName={plan.name}
        amount={plan.priceInr}
        businessId={businessId}
        businessName={businessName}
        onSuccess={() => {
          window.location.reload();
        }}
      />
    </>
  );
}
