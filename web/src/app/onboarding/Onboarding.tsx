'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { QRCodeSVG } from 'qrcode.react';
import { AlertCircle, ChevronLeft, Link2, MapPin } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { authService } from '@/services/authService';
import { claimAttribution, trackAcquisitionEvent } from '@/lib/acquisitionClient';
import { pixelTrack } from '@/lib/metaPixel';
import { lookUpMapsLink, type MapsListing } from '@/lib/mapsLinkClient';
import { businessTypeSuggestions, getReviewTopics, normalizeBusinessCategory, suggestBusinessType } from '@/config/businessCategories';
import { parseOnboardingBusiness } from '@/services/onboardingInput';
import { ArrowUpRight, CheckIcon, GoogleG, PixoraLogo, StarIcon, WhatsAppIcon } from '@/components/brand/PixoraBrand';
import { SaveLoginCard } from '@/components/auth/SaveLogin';
import { formatWhatsApp, normalizeWhatsApp } from '@/services/marketingSource';
import { PhoneFrame } from '@/components/home/Device';
import { WHATSAPP_URL } from '@/components/home/SiteFooter';

type Phase = 'loading' | 'account' | 'find' | 'details' | 'done' | 'exists';

type Listing = MapsListing;

interface Details {
  name: string;
  category: string;
  city: string;
  phone: string;
}

const TYPE_SUGGESTIONS = businessTypeSuggestions();
const ACTIVE_BIZ_KEY = 'pixora_active_business_slug';
const CATEGORY_KEY = 'pixora_onboarding_category';
const WHATSAPP_KEY = 'pixora_onboarding_whatsapp';
const EMPTY: Details = { name: '', category: '', city: '', phone: '' };
const GOOGLE_MAPS_URL = 'https://www.google.com/maps';
const ADD_TO_GOOGLE_URL = 'https://business.google.com/create';

const shortCategory = (name: string) => name.split(/,| & /)[0].trim();
const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || 'P';

function friendlyAuthError(message: string): string {
  if (/invalid login credentials/i.test(message)) return 'That email or password is wrong. Please try again.';
  if (/email not confirmed/i.test(message)) return 'Please confirm your email first. Check your inbox for the link.';
  if (/rate limit|too many/i.test(message)) return 'Too many tries. Please wait a minute and try again.';
  if (/password/i.test(message) && /(least|short|weak)/i.test(message)) return 'Use a longer password, at least 8 characters.';
  if (/invalid.*email|email.*invalid/i.test(message)) return 'Please enter a valid email address.';
  return 'Something went wrong. Please try again.';
}

async function freshToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token || null;
}

function setActiveSlug(slug: string) {
  try { localStorage.setItem(ACTIVE_BIZ_KEY, slug); } catch { /* private mode */ }
}

/** The WhatsApp number from step 1, kept across a Google sign-in redirect. */
function rememberWhatsApp(number: string | null) {
  try {
    if (number) sessionStorage.setItem(WHATSAPP_KEY, number);
    else sessionStorage.removeItem(WHATSAPP_KEY);
  } catch { /* storage blocked */ }
}
function rememberedWhatsApp(): string {
  try { return sessionStorage.getItem(WHATSAPP_KEY) || ''; } catch { return ''; }
}

function Spinner({ light = false }: { light?: boolean }) {
  return <i className={`pxo-spin${light ? ' pxo-spin-w' : ''}`} aria-hidden="true" />;
}

function Message({ kind, children }: { kind: 'err' | 'info'; children: React.ReactNode }) {
  return (
    <div className={`pxo-msg pxo-${kind}`} role={kind === 'err' ? 'alert' : 'status'}>
      {kind === 'err' ? <AlertCircle size={16} /> : <CheckIcon size={16} />}
      <span>{children}</span>
    </div>
  );
}

function Cta({ children, busy, disabled, type = 'submit', onClick }: { children: React.ReactNode; busy?: boolean; disabled?: boolean; type?: 'submit' | 'button'; onClick?: () => void }) {
  return (
    <button type={type} className="pxo-cta" disabled={busy || disabled} onClick={onClick}>
      <span>{children}</span>
      <span className="pxb-chip">{busy ? <Spinner /> : <ArrowUpRight size={18} />}</span>
    </button>
  );
}

function Progress({ step }: { step: number }) {
  return (
    <div className="pxo-bar" role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step} aria-label={`Step ${step} of 3`}>
      {[1, 2, 3].map((n) => <i key={n} data-on={n <= step ? '1' : '0'} />)}
    </div>
  );
}

/** Type-anything business type with suggestions (built-in types and universal families). */
function TypePicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const query = value.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!query) return TYPE_SUGGESTIONS.slice(0, 8);
    const guess = suggestBusinessType(value);
    const starts = TYPE_SUGGESTIONS.filter((s) => s.toLowerCase().startsWith(query));
    const contains = TYPE_SUGGESTIONS.filter((s) => !s.toLowerCase().startsWith(query) && s.toLowerCase().includes(query));
    return Array.from(new Set([...(guess ? [guess] : []), ...starts, ...contains])).filter((s) => s.toLowerCase() !== query).slice(0, 6);
  }, [query, value]);
  return (
    <span className="pxo-combo">
      <input
        className="pxo-input"
        role="combobox"
        aria-expanded={open && matches.length > 0}
        aria-controls="pxo-types"
        aria-autocomplete="list"
        autoComplete="off"
        maxLength={60}
        placeholder="e.g. Home decor store"
        value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
      />
      {open && matches.length > 0 && (
        <ul id="pxo-types" role="listbox" className="pxo-combo-list">
          {matches.map((m) => (
            <li key={m}>
              <button type="button" role="option" aria-selected={false} onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(m); setOpen(false); }}>{m}</button>
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}

/** What the owner's review page will roughly look like, updated as they type. */
function LivePreview({ name, type }: { name: string; type: string }) {
  const category = normalizeBusinessCategory(type || 'other');
  const title = name.trim() || 'Your business';
  return (
    <aside className="pxo-side" aria-hidden="true">
      <div className="pxo-side-in">
        <PhoneFrame width={268} height={552} lightStatus>
          <div className="pxo-pv">
            <div className="pxo-pv-cover">
              <Image src={category.mobileBackgroundImage || category.backgroundImage} alt="" fill sizes="270px" />
            </div>
            <div className="pxo-pv-sheet">
              <div className="pxo-pv-biz">
                <span className="pxo-pv-logo" style={{ background: category.defaultPrimaryColor }}>{initials(title)}</span>
                <span><b>{title}</b><small>{type ? shortCategory(type) : shortCategory(category.name)}</small></span>
              </div>
              <div className="pxo-pv-card">
                <GoogleG size={18} />
                <b>How was your visit?</b>
                <span className="pxh-stars">{[0, 1, 2, 3, 4].map((i) => <StarIcon key={i} size={22} filled={false} />)}</span>
              </div>
              <div className="pxo-pv-topics">
                <small>What did you like?</small>
                <span>{getReviewTopics(type || 'other').slice(0, 4).map((t) => <i key={t}>{t}</i>)}</span>
              </div>
              <div className="pxo-pv-btn"><GoogleG size={14} />Post on Google</div>
            </div>
          </div>
        </PhoneFrame>
        <span className="pxo-side-cap"><i />Your review page preview</span>
      </div>
    </aside>
  );
}

export default function Onboarding() {
  const searchParams = useSearchParams();
  const [phase, setPhase] = useState<Phase>('loading');
  const [session, setSession] = useState<Session | null>(null);

  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState<'start' | 'email' | 'google' | null>(null);
  const [whatsapp, setWhatsapp] = useState('');
  // Only if no-login previews are switched off in Supabase: fall back to an account.
  const [needAccount, setNeedAccount] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);

  const [linkText, setLinkText] = useState('');
  const [checking, setChecking] = useState(false);
  const [found, setFound] = useState<Listing | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [canPaste, setCanPaste] = useState(false);

  const [selected, setSelected] = useState<Listing | null>(null);
  const [details, setDetails] = useState<Details>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [business, setBusiness] = useState<{ slug: string; name: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const handled = useRef<string | null>(null);

  // A home page or ad link may say which kind of business this is.
  const preferredCategory = useMemo(() => {
    let raw = searchParams.get('category')?.trim() || '';
    try {
      if (raw) sessionStorage.setItem(CATEGORY_KEY, raw);
      else raw = sessionStorage.getItem(CATEGORY_KEY) || '';
    } catch { /* storage blocked */ }
    return raw ? suggestBusinessType(raw) || raw : '';
  }, [searchParams]);

  const afterSignIn = useCallback(async (next: Session) => {
    if (handled.current === next.access_token) return;
    handled.current = next.access_token;
    setSession(next);
    await authService.syncSessionUser();
    void claimAttribution();
    // A brand-new account (email or Google) counts as a Meta "CompleteRegistration".
    if (next.user?.created_at && Date.now() - Date.parse(next.user.created_at) < 15 * 60_000) {
      pixelTrack('CompleteRegistration', {}, `signup:${next.user.id}`);
    }
    try {
      const res = await fetch('/api/onboarding/business', { headers: { Authorization: `Bearer ${next.access_token}` } });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.business) {
        setActiveSlug(json.business.slug);
        setBusiness({ slug: json.business.slug, name: json.business.name });
        setPhase('exists');
        return;
      }
    } catch { /* fall through to the next step */ }
    // Keep the step-1 WhatsApp number now, so the owner can follow up even if they stop here.
    const number = rememberedWhatsApp();
    if (number) {
      void fetch('/api/onboarding/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${next.access_token}` },
        body: JSON.stringify({ whatsapp: number }),
      }).catch(() => undefined);
    }
    setPhase((current) => (current === 'loading' || current === 'account' ? 'find' : current));
  }, []);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }: { data: { session: Session | null } }) => {
      if (!alive) return;
      if (data.session) void afterSignIn(data.session);
      else setPhase('account');
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event: AuthChangeEvent, next: Session | null) => {
      if (event === 'SIGNED_IN' && next) void afterSignIn(next);
      if (event === 'TOKEN_REFRESHED' && next) setSession(next);
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [afterSignIn]);

  useEffect(() => { window.scrollTo({ top: 0 }); }, [phase]);

  /* ── Step 1: WhatsApp number only (no login; an account is made quietly) ── */

  const handleStart = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthInfo(null);
    const raw = whatsapp.trim();
    const number = normalizeWhatsApp(raw.startsWith('+') ? raw : raw.replace(/\D/g, '').replace(/^0(?=\d{10}$)/, ''));
    if (!number) return setAuthError('Enter your 10-digit WhatsApp number.');
    rememberWhatsApp(number);

    setAuthBusy('start');
    void trackAcquisitionEvent('signup_started');
    const { data, error } = await supabase.auth.signInAnonymously({
      options: { data: { phone: number, signup_method: 'whatsapp_preview' } },
    });
    if (error || !data?.session) {
      setAuthBusy(null);
      if (/anonymous/i.test(error?.message || '')) {
        // No-login previews are not switched on yet: ask for Google or email instead.
        setNeedAccount(true);
        setAuthInfo('One quick step: continue with Google or email so your page is saved.');
        return;
      }
      return setAuthError(friendlyAuthError(error?.message || ''));
    }
    await afterSignIn(data.session);
    setAuthBusy(null);
  };

  /* ── Returning owners: log in ──────────────────────────────────── */

  const handleGoogle = async () => {
    setAuthError(null);
    setAuthBusy('google');
    void trackAcquisitionEvent('signup_started');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/onboarding` },
    });
    if (error) {
      setAuthError(friendlyAuthError(error.message));
      setAuthBusy(null);
    }
  };

  const handleEmail = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthInfo(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return setAuthError('Please enter a valid email address.');
    if (authMode === 'signup' && password.length < 8) return setAuthError('Use at least 8 characters for your password.');
    if (!password) return setAuthError('Enter your password.');

    setAuthBusy('email');
    try {
      if (authMode === 'login') {
        const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) return setAuthError(friendlyAuthError(error.message));
        if (data.session) await afterSignIn(data.session);
        return;
      }
      void trackAcquisitionEvent('signup_started');
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: { data: { full_name: cleanEmail.split('@')[0] }, emailRedirectTo: `${window.location.origin}/onboarding` },
      });
      const alreadyThere = /already registered|already exists/i.test(error?.message || '') || (data?.user && data.user.identities?.length === 0);
      if (alreadyThere) {
        setAuthMode('login');
        return setAuthError('You already have an account with this email. Log in instead.');
      }
      if (error) return setAuthError(friendlyAuthError(error.message));
      if (data.session) await afterSignIn(data.session);
      else setAuthInfo(`We sent a link to ${cleanEmail}. Open it to confirm your email, then come back here and log in.`);
    } finally {
      setAuthBusy(null);
    }
  };

  const switchAccount = async () => {
    await authService.logout().catch(() => undefined);
    await supabase.auth.signOut().catch(() => undefined);
    handled.current = null;
    setSession(null);
    setBusiness(null);
    setFound(null);
    setLinkText('');
    setSelected(null);
    setDetails(EMPTY);
    setPassword('');
    setAuthMode('login');
    setPhase('account');
  };

  /* ── Step 2: connect the Google listing (free: read from a share link) ── */

  useEffect(() => {
    setCanPaste(typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function');
  }, []);

  const checkLink = async (text: string) => {
    if (!text.trim()) return setLinkError('Paste the link you copied from Google Maps.');
    setLinkError(null);
    setFound(null);
    setChecking(true);
    const result = await lookUpMapsLink(text);
    setChecking(false);
    if (result.ok) return setFound(result.listing);
    if (result.signedOut) {
      setAuthError(result.error);
      setAuthMode('login');
      setPhase('account');
      return;
    }
    setLinkError(result.error);
  };

  const pasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) return setLinkError('Nothing copied yet. In Google Maps tap Share, then Copy link.');
      setLinkText(text.trim());
      void checkLink(text);
    } catch {
      setLinkError('Your browser didn’t allow pasting. Press and hold the box, then tap Paste.');
    }
  };

  const chooseListing = (listing: Listing) => {
    setSelected(listing);
    setSaveError(null);
    setDetails({
      name: listing.name,
      category: preferredCategory || suggestBusinessType(listing.name),
      city: listing.city,
      phone: formatWhatsApp(rememberedWhatsApp()),
    });
    setPhase('details');
  };

  /* ── Step 3: details ───────────────────────────────────────────── */

  const setField = (key: keyof Details) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setDetails((d) => ({ ...d, [key]: e.target.value }));

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const payload = {
      name: details.name,
      category: details.category,
      city: details.city,
      phone: details.phone,
      placeId: selected?.placeId || '',
      mapsUrl: selected?.mapsUrl || '',
      reviewLink: selected && !selected.placeId ? selected.reviewUrl : '',
    };
    const check = parseOnboardingBusiness(payload);
    if (!check.ok) return setSaveError(check.error);

    const token = await freshToken();
    if (!token) {
      setAuthError('Your session ended. Please start again.');
      setAuthMode('signup');
      return setPhase('account');
    }
    setSaving(true);
    setSaveError(null);
    try {
      const res = await fetch('/api/onboarding/business', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (res.status === 409 && json?.business) {
        setActiveSlug(json.business.slug);
        setBusiness(json.business);
        setPhase('exists');
        return;
      }
      if (!res.ok || !json?.business?.slug) {
        setSaveError(json?.error || 'Your page could not be saved. Please try again.');
        return;
      }
      setActiveSlug(json.business.slug);
      setBusiness({ slug: json.business.slug, name: json.business.name });
      void trackAcquisitionEvent('business_profile_created', { businessId: json.business.id });
      void trackAcquisitionEvent('funnel_draft_created', { businessId: json.business.id });
      pixelTrack('Lead', { content_name: 'free_preview' }, `preview:${json.business.id}`);
      try { sessionStorage.removeItem(CATEGORY_KEY); } catch { /* ignore */ }
      rememberWhatsApp(null);
      setPhase('done');
    } catch {
      setSaveError('Could not reach the server. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  /* ── Done ──────────────────────────────────────────────────────── */

  const pageUrl = business && typeof window !== 'undefined' ? `${window.location.origin}/f/${business.slug}` : '';
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard blocked */ }
  };

  const showSide = phase === 'account' || phase === 'find' || phase === 'details';

  return (
    <div className="pxb pxo">
      <header className="pxo-top">
        <div className="pxo-top-in">
          <Link href="/" aria-label="Pixora Funnel home"><PixoraLogo size={32} /></Link>
          <a className="pxo-help" href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={16} />Help</a>
        </div>
      </header>

      <main className="pxo-main" data-solo={showSide ? undefined : '1'}>
        {phase === 'loading' && <div className="pxo-load"><Spinner /></div>}

        {phase === 'account' && (
          <section className="pxo-form" aria-labelledby="pxo-h">
            {authMode === 'signup' && (
              <>
                <Progress step={1} />
                <span className="pxo-eb">Step 1 of 3</span>
              </>
            )}
            <h1 id="pxo-h" className="pxo-h1">{authMode === 'signup' ? 'Create your free preview' : 'Welcome back'}</h1>
            <p className="pxo-lead">
              {authMode === 'signup'
                ? 'Your Google review page and QR in about a minute. No login, no card.'
                : 'Log in to open your review page and dashboard.'}
            </p>
            <div className="pxo-gap" />

            {authError && <Message kind="err">{authError}</Message>}
            {authInfo && <Message kind="info">{authInfo}</Message>}

            {authMode === 'signup' && !needAccount && (
              <form onSubmit={handleStart} noValidate>
                <label className="pxo-field">
                  <span>Your WhatsApp number</span>
                  <span className="pxo-phone">
                    <i aria-hidden="true">+91</i>
                    <input
                      className="pxo-input"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      maxLength={16}
                      placeholder="98765 43210"
                      value={whatsapp}
                      onChange={(e) => { setWhatsapp(e.target.value); setAuthError(null); }}
                    />
                  </span>
                  <span className="pxo-hint">We send your page link and QR here. No OTP, no password.</span>
                </label>
                <div style={{ height: 6 }} />
                <Cta busy={authBusy === 'start'}>Continue</Cta>
              </form>
            )}

            {(authMode === 'login' || needAccount) && (
              <>
                <button type="button" className="pxo-google" onClick={handleGoogle} disabled={authBusy !== null}>
                  {authBusy === 'google' ? <Spinner /> : <GoogleG size={20} />}
                  Continue with Google
                </button>
                <div className="pxo-or">or use email</div>

                <form onSubmit={handleEmail} noValidate>
                  <label className="pxo-field">
                    <span>Email</span>
                    <input className="pxo-input" type="email" inputMode="email" autoComplete="email" placeholder="you@business.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                  </label>
                  <label className="pxo-field">
                    <span>Password</span>
                    <span className="pxo-pw">
                      <input className="pxo-input" type={showPassword ? 'text' : 'password'} autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} placeholder={authMode === 'signup' ? 'At least 8 characters' : 'Your password'} value={password} onChange={(e) => setPassword(e.target.value)} />
                      <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
                    </span>
                  </label>
                  <div style={{ height: 6 }} />
                  <Cta busy={authBusy === 'email'} disabled={authBusy === 'google'}>{authMode === 'signup' ? 'Create account' : 'Log in'}</Cta>
                </form>
                {authMode === 'login' && (
                  <p className="pxo-who" style={{ marginTop: 12 }}>
                    <Link className="pxo-link" href="/login?forgot=1">Forgot password?</Link>
                  </p>
                )}
              </>
            )}

            <p className="pxo-switch">
              {authMode === 'signup' ? 'Already have an account? ' : 'New to Pixora? '}
              <button type="button" className="pxo-link" onClick={() => { setAuthMode(authMode === 'signup' ? 'login' : 'signup'); setAuthError(null); setAuthInfo(null); }}>
                {authMode === 'signup' ? 'Log in' : 'Make a free preview'}
              </button>
            </p>

            {authMode === 'signup' && (
              <div className="pxo-ticks">
                <span className="pxb-ck"><CheckIcon />No login needed</span>
                <span className="pxb-ck"><CheckIcon />Free preview, no time limit</span>
                <span className="pxb-ck"><CheckIcon />Pay once to go live</span>
              </div>
            )}
          </section>
        )}

        {phase === 'find' && (
          <section className="pxo-form" aria-labelledby="pxo-h">
            <Progress step={2} />
            <span className="pxo-eb">Step 2 of 3</span>
            <h1 id="pxo-h" className="pxo-h1">Connect your Google listing</h1>
            <p className="pxo-lead">Copy your business link from Google Maps and paste it here. We set up your Google review link from it.</p>
            <div className="pxo-gap" />

            <ol className="pxo-how">
              <li>
                <span className="pxo-how-n">1</span>
                <span className="pxo-how-t">
                  <b>Open your business on Google Maps</b>
                  <a className="pxo-how-btn" href={GOOGLE_MAPS_URL} target="_blank" rel="noopener noreferrer"><MapPin size={15} />Open Google Maps</a>
                </span>
              </li>
              <li>
                <span className="pxo-how-n">2</span>
                <span className="pxo-how-t"><b>Tap Share, then Copy link</b><small>Share is under the business name.</small></span>
              </li>
              <li>
                <span className="pxo-how-n">3</span>
                <span className="pxo-how-t"><b>Come back and paste it below</b></span>
              </li>
            </ol>

            <form onSubmit={(e) => { e.preventDefault(); void checkLink(linkText); }} noValidate>
              <label className="pxo-field">
                <span>Your Google Maps link</span>
                <span className="pxo-search">
                  <Link2 size={18} aria-hidden="true" />
                  <input
                    className="pxo-input"
                    type="text"
                    inputMode="url"
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    placeholder="maps.app.goo.gl/…"
                    value={linkText}
                    onChange={(e) => { setLinkText(e.target.value); setFound(null); setLinkError(null); }}
                    onPaste={(e) => {
                      const pasted = e.clipboardData.getData('text').trim();
                      if (!pasted) return;
                      e.preventDefault();
                      setLinkText(pasted);
                      void checkLink(pasted);
                    }}
                  />
                  {canPaste && <button type="button" onClick={pasteFromClipboard} disabled={checking}>Paste</button>}
                </span>
              </label>

              <div aria-live="polite" aria-busy={checking}>
                {linkError && <Message kind="err">{linkError}</Message>}
                {checking && <div className="pxo-skel" />}
                {found && !checking && (
                  <div className="pxo-found">
                    <span className="pxo-pin"><GoogleG size={18} /></span>
                    <span className="pxo-place-t">
                      <b>{found.name || 'Your business'}</b>
                      <small>{found.city ? `${found.city} · ` : ''}Google review link ready</small>
                    </span>
                    <span className="pxo-found-ok"><CheckIcon size={14} /></span>
                  </div>
                )}
              </div>

              <div style={{ height: 8 }} />
              {found && !checking
                ? <Cta type="button" onClick={() => chooseListing(found)}>Continue</Cta>
                : <Cta busy={checking} disabled={!linkText.trim()}>Check my link</Cta>}
            </form>

            <p className="pxo-who">
              Not on Google Maps yet? <a className="pxo-link" href={ADD_TO_GOOGLE_URL} target="_blank" rel="noopener noreferrer">Add your business on Google</a> for free, then come back.
            </p>
            {session?.user?.email ? (
              <p className="pxo-who" style={{ marginTop: 8 }}>
                Signed in as {session.user.email} · <button type="button" className="pxo-link" onClick={switchAccount}>Switch account</button>
              </p>
            ) : session?.user?.is_anonymous ? (
              <p className="pxo-who" style={{ marginTop: 8 }}>
                Already have an account? <button type="button" className="pxo-link" onClick={switchAccount}>Log in</button>
              </p>
            ) : null}
          </section>
        )}

        {phase === 'details' && (
          <section className="pxo-form" aria-labelledby="pxo-h">
            <button type="button" className="pxo-back" onClick={() => setPhase('find')}><ChevronLeft size={18} />Back</button>
            <Progress step={3} />
            <span className="pxo-eb">Step 3 of 3</span>
            <h1 id="pxo-h" className="pxo-h1">Check your details</h1>
            <p className="pxo-lead">This is what customers see on your review page. You can change it later.</p>
            <div className="pxo-gap" />

            <form onSubmit={handleCreate} noValidate>
              {selected && (
                <div className="pxo-linked">
                  <span className="pxo-pin" style={{ background: '#fff' }}><GoogleG size={18} /></span>
                  <span className="pxo-linked-t">
                    <b><CheckIcon size={14} />Linked to Google</b>
                    <small>{selected.name}{selected.city ? ` · ${selected.city}` : ''}</small>
                  </span>
                  <button type="button" className="pxo-link" onClick={() => setPhase('find')}>Change</button>
                </div>
              )}

              <label className="pxo-field">
                <span>Business name</span>
                <input className="pxo-input" autoComplete="organization" maxLength={80} value={details.name} onChange={setField('name')} />
              </label>
              <label className="pxo-field">
                <span>Type of business</span>
                <TypePicker value={details.category} onChange={(category) => setDetails((d) => ({ ...d, category }))} />
                <span className="pxo-hint">Type anything, like &ldquo;Home decor store&rdquo;. It sets the review topics your customers can tap.</span>
              </label>
              <label className="pxo-field">
                <span>City</span>
                <input className="pxo-input" autoComplete="address-level2" maxLength={60} value={details.city} onChange={setField('city')} />
              </label>
              <label className="pxo-field">
                <span>WhatsApp number <small>shown on your page</small></span>
                <input className="pxo-input" type="tel" inputMode="tel" autoComplete="tel" maxLength={20} placeholder="98765 43210" value={details.phone} onChange={setField('phone')} />
                <span className="pxo-hint">Customers can call or WhatsApp you from your page. Clear it to hide the buttons.</span>
              </label>

              <div className="pxo-foot">
                {saveError && <Message kind="err">{saveError}</Message>}
                <Cta busy={saving}>Create my free preview</Cta>
                <p className="pxo-foot-note">Free to build and check. Pay once when you want customers to use it.</p>
              </div>
            </form>
          </section>
        )}

        {(phase === 'done' || phase === 'exists') && business && (
          <section className="pxo-form pxo-done" aria-labelledby="pxo-h">
            <span className="pxo-ok"><CheckIcon size={30} /></span>
            <h1 id="pxo-h" className="pxo-h1" style={{ marginTop: 18 }}>
              {phase === 'done' ? 'Your preview is ready' : 'You already have a review page'}
            </h1>
            <p className="pxo-lead">
              {phase === 'done'
                ? `${business.name} now has its own review page and QR code. Open it to see exactly what customers will see.`
                : `${business.name} is set up on this account. Open it or manage it from your dashboard.`}
            </p>

            <div className="pxo-qrcard">
              <div className="pxo-qr"><QRCodeSVG value={pageUrl} size={176} level="M" marginSize={0} /></div>
              <div className="pxo-url">
                <span>{pageUrl.replace(/^https?:\/\//, '')}</span>
                <button type="button" onClick={copyLink}>{copied ? 'Copied' : 'Copy link'}</button>
              </div>
            </div>

            <div className="pxo-acts">
              <a className="pxo-cta" href={`/f/${business.slug}`}>
                <span>Open my preview</span>
                <span className="pxb-chip"><ArrowUpRight size={18} /></span>
              </a>
              <Link className="pxo-2nd" href="/dashboard">Go to dashboard</Link>
            </div>
            <p className="pxo-note">
              Until you go live, customers who scan see “not live yet”. Pay once from your preview or dashboard, and this same link and QR start working.
            </p>
            {session?.user?.is_anonymous && (
              <SaveLoginCard note="Your preview is saved on this phone only. Add Google or your email so you can open your dashboard from any phone. Optional." />
            )}
          </section>
        )}

        {showSide && <LivePreview name={phase === 'details' ? details.name : found?.name || ''} type={phase === 'details' ? details.category : preferredCategory || 'Café & Coffee Roastery'} />}
      </main>
    </div>
  );
}
