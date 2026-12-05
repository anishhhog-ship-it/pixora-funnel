'use client';

import { FormEvent, Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { destinationAfterSignIn, safeRedirect } from '@/lib/postSignIn';
import { ArrowUpRight, CheckIcon, GoogleG, PixoraLogo, WhatsAppIcon } from '@/components/brand/PixoraBrand';
import { COMPANY } from '@/config/company';

function friendly(message: string): string {
  if (/invalid login credentials/i.test(message)) return 'That email or password is wrong. Please try again.';
  if (/email not confirmed/i.test(message)) return 'Please confirm your email first. Check your inbox for the link.';
  if (/rate limit|too many/i.test(message)) return 'Too many tries. Please wait a minute and try again.';
  return 'Something went wrong. Please try again.';
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requested = safeRedirect(searchParams.get('redirect'));

  const [mode, setMode] = useState<'login' | 'reset'>(() => (searchParams.get('forgot') === '1' ? 'reset' : 'login'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<'email' | 'google' | 'route' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const routed = useRef(false);

  const goOn = async () => {
    if (routed.current) return;
    routed.current = true;
    setBusy('route');
    router.replace(await destinationAfterSignIn(requested));
  };

  // Already signed in (or back from Google): continue to the right place.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }: { data: { session: Session | null } }) => {
      if (data.session) void goOn();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      if (event === 'SIGNED_IN' && session) void goOn();
    });
    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGoogle = async () => {
    setError(null);
    setBusy('google');
    const back = `${window.location.origin}/login${requested ? `?redirect=${encodeURIComponent(requested)}` : ''}`;
    const { error: oauthError } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: back } });
    if (oauthError) {
      setError(friendly(oauthError.message));
      setBusy(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return setError('Please enter a valid email address.');

    if (mode === 'reset') {
      setBusy('email');
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      setBusy(null);
      if (resetError) return setError(friendly(resetError.message));
      setInfo(`If an account exists for ${cleanEmail}, we have sent a link to set a new password. Check your inbox.`);
      return;
    }

    if (!password) return setError('Enter your password.');
    setBusy('email');
    const { data, error: signInError } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
    if (signInError || !data.session) {
      setBusy(null);
      return setError(friendly(signInError?.message || ''));
    }
    await goOn();
  };

  if (busy === 'route') {
    return <div className="pxb pxo"><div className="pxo-load"><i className="pxo-spin" aria-hidden="true" /><span className="sr-only">Signing you in…</span></div></div>;
  }

  return (
    <div className="pxb pxo">
      <header className="pxo-top">
        <div className="pxo-top-in">
          <Link href="/" aria-label="Pixora Funnel home"><PixoraLogo size={32} /></Link>
          <a className="pxo-help" href={COMPANY.whatsapp} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={16} />Help</a>
        </div>
      </header>
      <main className="pxo-main" data-solo="1">
        <section className="pxo-form" aria-labelledby="pxl-h" style={{ paddingTop: 28 }}>
          <span className="pxo-eb">{mode === 'reset' ? 'Reset password' : 'Log in'}</span>
          <h1 id="pxl-h" className="pxo-h1">{mode === 'reset' ? 'Forgot your password?' : 'Welcome back'}</h1>
          <p className="pxo-lead">
            {mode === 'reset'
              ? 'Enter your email and we will send you a link to set a new one.'
              : 'Log in to manage your review page, QR codes and customers.'}
          </p>
          <div className="pxo-gap" />

          {error && <div className="pxo-msg pxo-err" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
          {info && <div className="pxo-msg pxo-info" role="status"><CheckIcon size={16} /><span>{info}</span></div>}

          {mode === 'login' && (
            <>
              <button type="button" className="pxo-google" onClick={handleGoogle} disabled={busy !== null}>
                {busy === 'google' ? <i className="pxo-spin" /> : <GoogleG size={20} />}
                Continue with Google
              </button>
              <div className="pxo-or">or use email</div>
            </>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <label className="pxo-field">
              <span>Email</span>
              <input className="pxo-input" type="email" inputMode="email" autoComplete="email" placeholder="you@business.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            {mode === 'login' && (
              <label className="pxo-field">
                <span style={{ display: 'flex', justifyContent: 'space-between' }}>
                  Password
                  <button type="button" className="pxo-link" style={{ fontSize: 13.5 }} onClick={() => { setMode('reset'); setError(null); setInfo(null); }}>Forgot?</button>
                </span>
                <span className="pxo-pw">
                  <input className="pxo-input" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} />
                  <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
                </span>
              </label>
            )}
            <div style={{ height: 6 }} />
            <button type="submit" className="pxo-cta" disabled={busy !== null}>
              <span>{mode === 'reset' ? 'Send reset link' : 'Log in'}</span>
              <span className="pxb-chip">{busy === 'email' ? <i className="pxo-spin" /> : <ArrowUpRight size={18} />}</span>
            </button>
          </form>

          <p className="pxo-switch">
            {mode === 'reset'
              ? <button type="button" className="pxo-link" onClick={() => { setMode('login'); setError(null); setInfo(null); }}>Back to log in</button>
              : <>New to Pixora? <Link className="pxo-link" href="/onboarding">Create your free preview</Link></>}
          </p>
        </section>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="pxb pxo"><div className="pxo-load"><i className="pxo-spin" aria-hidden="true" /></div></div>}>
      <LoginContent />
    </Suspense>
  );
}
