import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { SplashScreen } from 'expo-router';
import type { Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { ApiError, ownerGet } from '@/lib/api';
import { DEMO } from '@/lib/config';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

interface SessionValue {
  /** Signed in AND confirmed as the super admin. */
  ready: boolean;
  isLoading: boolean;
  email: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<SessionValue | null>(null);

export function useSession(): SessionValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession must be used inside SessionProvider');
  return v;
}

async function confirmOwner(): Promise<string> {
  const me = await ownerGet<{ email: string }>('/api/owner/me');
  return me.email;
}

export function SessionProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState<string | null>(DEMO ? 'owner@example.com' : null);
  const [isLoading, setIsLoading] = useState(() => !DEMO && isSupabaseConfigured());

  useEffect(() => {
    if (DEMO || !isSupabaseConfigured()) return;
    let mounted = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      if (data.session) {
        try {
          const ownerEmail = await confirmOwner();
          if (!mounted) return;
          setSession(data.session);
          setEmail(ownerEmail);
        } catch (err) {
          // Not the owner any more, or the session ended: start again. Offline keeps the session.
          if (err instanceof ApiError && (err.status === 401 || err.status === 403)) await supabase.auth.signOut();
          else if (mounted) { setSession(data.session); setEmail(data.session.user.email || null); }
        }
      }
      if (mounted) setIsLoading(false);
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_OUT') { setSession(null); setEmail(null); }
      else if (event === 'TOKEN_REFRESHED' && next) setSession(next);
    });
    return () => { mounted = false; sub.subscription.unsubscribe(); };
  }, []);

  const signIn = useCallback(async (rawEmail: string, password: string) => {
    if (!isSupabaseConfigured()) throw new Error('This build is missing its Supabase settings.');
    const { data, error } = await supabase.auth.signInWithPassword({ email: rawEmail.trim().toLowerCase(), password });
    if (error || !data.session) throw new Error(/invalid login/i.test(error?.message || '') ? 'Wrong email or password.' : error?.message || 'Could not sign in.');
    try {
      const ownerEmail = await confirmOwner();
      setSession(data.session);
      setEmail(ownerEmail);
    } catch (err) {
      await supabase.auth.signOut();
      throw err instanceof ApiError && err.status === 403 ? new Error('This app is only for the Pixora super admin account.') : err;
    }
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setEmail(null);
  }, []);

  const value = useMemo<SessionValue>(() => ({
    ready: DEMO || Boolean(session && email),
    isLoading,
    email,
    signIn,
    signOut,
  }), [session, email, isLoading, signIn, signOut]);

  useEffect(() => {
    if (!isLoading) SplashScreen.hideAsync().catch(() => undefined);
  }, [isLoading]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
