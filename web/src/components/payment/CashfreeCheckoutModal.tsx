'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Lock, ShieldCheck, X, Loader2, Truck, AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { getPricingPlan } from '@/config/pricing';
import { trackAcquisitionEvent } from '@/lib/acquisitionClient';
import { pixelTrack } from '@/lib/metaPixel';

/**
 * Cashfree checkout. Same props as the old PaymentGatewayModal so callers only
 * swap the import. The browser never decides price or success: the server
 * prices the plan, and unlocks only after Cashfree confirms the payment.
 */
interface CashfreeCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  planId?: string;
  planName?: string;
  amount?: number;
  businessId?: string;
  businessName?: string;
  onSuccess?: () => void;
}

declare global {
  interface Window {
    Cashfree?: (options: { mode: 'sandbox' | 'production' }) => {
      checkout: (options: { paymentSessionId: string; redirectTarget?: '_self' | '_blank' | '_top' | '_modal' }) => Promise<unknown>;
    };
  }
}

const SDK_URL = 'https://sdk.cashfree.com/js/v3/cashfree.js';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function loadCashfreeSdk(): Promise<NonNullable<Window['Cashfree']>> {
  return new Promise((resolve, reject) => {
    if (window.Cashfree) return resolve(window.Cashfree);
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SDK_URL}"]`);
    const script = existing || document.createElement('script');
    script.addEventListener('load', () => (window.Cashfree ? resolve(window.Cashfree) : reject(new Error('Payment SDK failed to load'))));
    script.addEventListener('error', () => reject(new Error('Payment SDK failed to load. Check your connection.')));
    if (!existing) {
      script.src = SDK_URL;
      script.async = true;
      document.head.appendChild(script);
    }
  });
}

const formatInr = (rupees: number) => `₹${rupees.toLocaleString('en-IN')}`;

export default function CashfreeCheckoutModal(props: CashfreeCheckoutModalProps) {
  // Mount the body only while open so every opening starts with fresh state.
  if (!props.isOpen) return null;
  return <CheckoutBody {...props} />;
}

function CheckoutBody({
  onClose,
  planId = 'lifetime_software',
  planName,
  amount,
  businessId,
  businessName,
}: CashfreeCheckoutModalProps) {
  const plan = getPricingPlan(planId);
  const includesNfc = Boolean(plan?.includes_nfc);
  const displayName = planName || plan?.name || 'Lifetime plan';
  const displayAmount = amount ?? (plan ? plan.price_paise / 100 : 0);
  const hasBusiness = Boolean(businessId && UUID_RE.test(businessId));

  const [sessionState, setSessionState] = useState<'checking' | 'signed_in' | 'signed_out'>('checking');
  const [phone, setPhone] = useState('');
  const [shipping, setShipping] = useState({ name: '', address: '', city: '', state: '', pincode: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }: { data: { session: { access_token?: string } | null } }) => {
      if (!cancelled) setSessionState(data.session?.access_token ? 'signed_in' : 'signed_out');
    });
    return () => { cancelled = true; };
  }, []);

  const setShip = (key: keyof typeof shipping) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setShipping((prev) => ({ ...prev, [key]: e.target.value }));

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const digits = phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (includesNfc) {
      if (!shipping.name.trim() || shipping.address.trim().length < 8 || !shipping.city.trim() || !shipping.state.trim() || !/^\d{6}$/.test(shipping.pincode.trim())) {
        setError('Enter the full delivery address for your NFC card, including a 6-digit pincode.');
        return;
      }
    }

    setSubmitting(true);
    void trackAcquisitionEvent('checkout_started', { businessId });
    pixelTrack('InitiateCheckout', { currency: 'INR', value: displayAmount, content_name: plan?.slug || 'lifetime_software' });
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setSessionState('signed_out');
        setSubmitting(false);
        return;
      }
      const res = await fetch('/api/payments/cashfree/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({
          businessId,
          planSlug: planId,
          phone: digits,
          ...(includesNfc ? { shipping } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success || !json.paymentSessionId) {
        throw new Error(json.error || 'Could not start the payment. Please try again.');
      }
      const cashfree = await loadCashfreeSdk();
      await cashfree({ mode: json.mode === 'production' ? 'production' : 'sandbox' }).checkout({
        paymentSessionId: json.paymentSessionId,
        redirectTarget: '_self',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the payment.');
      setSubmitting(false);
    }
  };

  const loginHref = `/login?redirect=${encodeURIComponent(typeof window !== 'undefined' ? window.location.pathname : '/dashboard')}`;
  const inputClass = 'w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100';

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="cf-checkout-title">
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 p-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700">Unlock {businessName || 'your review page'}</p>
            <h2 id="cf-checkout-title" className="mt-1 text-lg font-extrabold text-slate-900">{displayName}</h2>
            <p className="mt-0.5 text-sm text-slate-500"><span className="text-xl font-extrabold text-slate-900">{formatInr(displayAmount)}</span> one-time</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          {!hasBusiness ? (
            <div className="space-y-4 text-center">
              <p className="text-sm text-slate-600">Create your free preview first. You can go live from it any time.</p>
              <Link href="/onboarding" className="block w-full rounded-xl bg-slate-900 py-3.5 text-sm font-bold text-white hover:bg-black">Create free preview</Link>
            </div>
          ) : sessionState === 'checking' ? (
            <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-slate-400" aria-label="Loading" /></div>
          ) : sessionState === 'signed_out' ? (
            <div className="space-y-4 text-center">
              <p className="text-sm text-slate-600">Sign in with the account that owns this business to continue.</p>
              <a href={loginHref} className="block w-full rounded-xl bg-slate-900 py-3.5 text-sm font-bold text-white hover:bg-black">Sign in to pay</a>
            </div>
          ) : (
            <form onSubmit={handlePay} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="cf-phone" className="text-xs font-semibold text-slate-700">Mobile number</label>
                <input id="cf-phone" type="tel" inputMode="numeric" autoComplete="tel" placeholder="98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
                <p className="text-[11px] text-slate-500">For your payment receipt and order updates.</p>
              </div>

              {includesNfc && (
                <fieldset className="space-y-3 rounded-2xl border border-slate-200 p-4">
                  <legend className="flex items-center gap-1.5 px-1 text-xs font-bold text-slate-800"><Truck className="h-3.5 w-3.5 text-blue-700" />NFC card delivery address</legend>
                  <input aria-label="Recipient name" placeholder="Recipient name" autoComplete="name" value={shipping.name} onChange={setShip('name')} className={inputClass} />
                  <textarea aria-label="Address" placeholder="Shop / building, street, area" autoComplete="street-address" value={shipping.address} onChange={setShip('address')} className={`${inputClass} h-20 py-2 resize-none`} />
                  <div className="grid grid-cols-2 gap-3">
                    <input aria-label="City" placeholder="City" autoComplete="address-level2" value={shipping.city} onChange={setShip('city')} className={inputClass} />
                    <input aria-label="State" placeholder="State" autoComplete="address-level1" value={shipping.state} onChange={setShip('state')} className={inputClass} />
                  </div>
                  <input aria-label="Pincode" placeholder="Pincode" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={shipping.pincode} onChange={setShip('pincode')} className={inputClass} />
                </fieldset>
              )}

              {error && (
                <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}
                </p>
              )}

              <button type="submit" disabled={submitting} className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3.5 text-sm font-bold text-white hover:bg-black disabled:opacity-70">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                {submitting ? 'Opening secure checkout…' : `Pay ${formatInr(displayAmount)} and unlock`}
              </button>
              <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />Secured by Cashfree · UPI, cards, net banking
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
