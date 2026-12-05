'use client';

import { FormEvent, useEffect, useState } from 'react';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { CheckIcon, GoogleG } from '@/components/brand/PixoraBrand';

/**
 * Free previews start without a login (a Supabase anonymous user, kept on
 * this phone only). These helpers let the owner "save" that account later by
 * adding Google or an email, so they can open it from any phone. Their page,
 * QR and data stay exactly the same.
 */

/** Whether the signed-in user still has no login (anonymous). */
export function useAnonymousUser(): { anonymous: boolean; ready: boolean } {
  const [state, setState] = useState({ anonymous: false, ready: false });
  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }: { data: { session: Session | null } }) => {
      if (alive) setState({ anonymous: Boolean(data.session?.user?.is_anonymous), ready: true });
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event: AuthChangeEvent, next: Session | null) => {
      if (alive) setState({ anonymous: Boolean(next?.user?.is_anonymous), ready: true });
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);
  return state;
}

function friendlyError(message: string): string {
  if (/already|registered|exists|in use/i.test(message)) return 'This email already has a Pixora account. Log out and log in with it instead.';
  if (/rate limit|too many/i.test(message)) return 'Too many tries. Please wait a minute and try again.';
  if (/invalid.*email|email.*invalid/i.test(message)) return 'Please enter a valid email address.';
  return 'That did not work. Please try again.';
}

/** Slim dashboard banner for owners who still have no login. */
export function SaveLoginBanner() {
  const { anonymous } = useAnonymousUser();
  const [open, setOpen] = useState(false);
  if (!anonymous) return null;
  return (
    <div className="pxs-banner">
      {open ? (
        <SaveLoginCard />
      ) : (
        <div className="pxs-banner-row">
          <span className="pxs-banner-t">
            <b>Save your login</b>
            <small>Your account is on this phone only. Add Google or email to open it anywhere.</small>
          </span>
          <button type="button" onClick={() => setOpen(true)}>Save</button>
        </div>
      )}
    </div>
  );
}

/**
 * "Save your login" card. Google links in one tap (needs "manual linking" on
 * in Supabase); email sends a confirmation link, after which a password can be
 * set in Settings → Account.
 */
export function SaveLoginCard({ afterGoogle = '/dashboard', title = 'Save your login', note }: { afterGoogle?: string; title?: string; note?: string }) {
  const [mode, setMode] = useState<'pick' | 'email' | 'sent'>('pick');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState<'google' | 'email' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const withGoogle = async () => {
    setError(null);
    setBusy('google');
    const { error: linkError } = await supabase.auth.linkIdentity({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}${afterGoogle}` },
    });
    if (linkError) {
      setBusy(null);
      setMode('email');
      setError(/manual linking|disabled|not enabled/i.test(linkError.message)
        ? 'Google is not switched on for this yet. Use your email instead.'
        : 'Could not open Google. Use your email instead.');
    }
  };

  const withEmail = async (e: FormEvent) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return setError('Please enter a valid email address.');
    setError(null);
    setBusy('email');
    const { error: updateError } = await supabase.auth.updateUser(
      { email: clean },
      { emailRedirectTo: `${window.location.origin}/dashboard/settings?tab=account` },
    );
    setBusy(null);
    if (updateError) return setError(friendlyError(updateError.message));
    setMode('sent');
  };

  return (
    <div className="pxs-card">
      <b className="pxs-t">{title}</b>
      <p className="pxs-p">{note || 'Your preview is saved on this phone only. Add Google or your email to open it from any phone.'}</p>

      {error && <div className="pxo-msg pxo-err" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}

      {mode === 'sent' ? (
        <div className="pxo-msg pxo-info" role="status">
          <CheckIcon size={16} />
          <span>We sent a link to <b>{email.trim().toLowerCase()}</b>. Open it to finish, then set a password in Settings → Account.</span>
        </div>
      ) : (
        <>
          <button type="button" className="pxo-google" onClick={withGoogle} disabled={busy !== null}>
            {busy === 'google' ? <i className="pxo-spin" aria-hidden="true" /> : <GoogleG size={20} />}
            Save with Google
          </button>
          {mode === 'pick' ? (
            <button type="button" className="pxs-link" onClick={() => { setMode('email'); setError(null); }}>Use email instead</button>
          ) : (
            <form className="pxs-form" onSubmit={withEmail} noValidate>
              <input className="pxo-input" type="email" inputMode="email" autoComplete="email" placeholder="you@business.com" aria-label="Your email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <button type="submit" className="pxs-send" disabled={busy !== null}>{busy === 'email' ? <i className="pxo-spin pxo-spin-w" aria-hidden="true" /> : 'Send link'}</button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
