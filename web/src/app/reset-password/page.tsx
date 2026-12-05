'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { ArrowUpRight, CheckIcon, PixoraLogo } from '@/components/brand/PixoraBrand';

/** Landing page of the "reset your password" email: set a new password. */
export default function ResetPasswordPage() {
  const [ready, setReady] = useState<'checking' | 'ok' | 'expired'>('checking');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      if ((event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') && session) setReady('ok');
    });
    supabase.auth.getSession().then(({ data }: { data: { session: Session | null } }) => {
      if (data.session) setReady('ok');
      else setTimeout(() => setReady((r) => (r === 'checking' ? 'expired' : r)), 2500);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError('Use at least 8 characters.');
    setBusy(true);
    setError(null);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) return setError(/same/i.test(updateError.message) ? 'Choose a password you have not used before.' : 'Could not save your new password. Please try again.');
    setDone(true);
  };

  return (
    <div className="pxb pxo">
      <header className="pxo-top"><div className="pxo-top-in"><Link href="/" aria-label="Pixora Funnel home"><PixoraLogo size={32} /></Link></div></header>
      <main className="pxo-main" data-solo="1">
        <section className="pxo-form" style={{ paddingTop: 28 }}>
          <span className="pxo-eb">Reset password</span>
          <h1 className="pxo-h1">{done ? 'Password updated' : 'Set a new password'}</h1>
          {ready === 'checking' && <div className="pxo-load" style={{ minHeight: 160 }}><i className="pxo-spin" /></div>}
          {ready === 'expired' && !done && (
            <>
              <p className="pxo-lead">This link has expired or was already used. Ask for a new one from the log in page.</p>
              <div className="pxo-gap" />
              <Link href="/login" className="pxo-cta"><span>Back to log in</span><span className="pxb-chip"><ArrowUpRight size={18} /></span></Link>
            </>
          )}
          {ready === 'ok' && !done && (
            <form onSubmit={save} noValidate>
              <p className="pxo-lead">Choose a new password for your Pixora account.</p>
              <div className="pxo-gap" />
              {error && <div className="pxo-msg pxo-err" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
              <label className="pxo-field">
                <span>New password</span>
                <span className="pxo-pw">
                  <input className="pxo-input" type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} />
                  <button type="button" onClick={() => setShow((v) => !v)}>{show ? 'Hide' : 'Show'}</button>
                </span>
              </label>
              <button type="submit" className="pxo-cta" disabled={busy}>
                <span>Save new password</span>
                <span className="pxb-chip">{busy ? <i className="pxo-spin" /> : <ArrowUpRight size={18} />}</span>
              </button>
            </form>
          )}
          {done && (
            <>
              <div className="pxo-msg pxo-info" role="status" style={{ marginTop: 16 }}><CheckIcon size={16} /><span>Your password has been changed.</span></div>
              <Link href="/login" className="pxo-cta"><span>Continue</span><span className="pxb-chip"><ArrowUpRight size={18} /></span></Link>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
