'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Home, Link2, BarChart3, Wallet, LogOut, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { PartnerAuthError, partnerFetch } from '@/lib/partnerClient';
import { PartnerContext, type PartnerMe } from './PartnerContext';

const TABS = [
  { href: '/partners', label: 'Home', icon: Home, match: (p: string) => p === '/partners' },
  { href: '/partners/links', label: 'Links', icon: Link2, match: (p: string) => p.startsWith('/partners/links') },
  { href: '/partners/activity', label: 'Activity', icon: BarChart3, match: (p: string) => p.startsWith('/partners/activity') },
  { href: '/partners/wallet', label: 'Wallets', icon: Wallet, match: (p: string) => p.startsWith('/partners/wallet') },
];

export default function PartnerLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/partners';
  const router = useRouter();
  const [me, setMe] = useState<PartnerMe | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    partnerFetch<PartnerMe & { success: boolean }>('/api/partners/me')
      .then((data) => { if (!cancelled) setMe(data); })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof PartnerAuthError) router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
        else setError(err instanceof Error ? err.message : 'Could not open the partner area.');
      });
    return () => { cancelled = true; };
    // Load once per visit; pages refetch their own data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    router.replace('/login');
  };

  if (error) {
    return (
      <main className="pxb min-h-screen bg-[#F7F8F5] flex items-center justify-center p-6">
        <div className="w-full max-w-sm rounded-3xl border border-[#ECEEEA] bg-white p-6 text-center">
          <h1 className="text-lg font-semibold text-[#0D0F0E]">Partner area unavailable</h1>
          <p className="mt-2 text-sm text-[#5E625F]">{error}</p>
          <button type="button" onClick={signOut} className="mt-5 h-11 w-full rounded-xl bg-black text-sm font-bold text-white">Sign in with another account</button>
        </div>
      </main>
    );
  }

  if (!me) {
    return (
      <main className="pxb min-h-screen bg-[#F7F8F5] flex items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-[#008044]" aria-label="Loading" />
      </main>
    );
  }

  return (
    <PartnerContext.Provider value={me}>
      <div className="pxb min-h-screen bg-[#F7F8F5] text-[#0D0F0E]">
        <div className="mx-auto w-full max-w-md pb-28">
          {children}
          <div className="px-[18px] pt-2">
            <button type="button" onClick={signOut} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#E5E9E2] bg-white text-sm font-semibold text-[#5E625F]">
              <LogOut className="h-4 w-4" aria-hidden="true" />Sign out
            </button>
          </div>
        </div>
        <nav aria-label="Partner" className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E5E9E2] bg-white/90 backdrop-blur-xl">
          <div className="mx-auto grid max-w-md grid-cols-4 px-2.5 pb-[max(env(safe-area-inset-bottom),14px)] pt-2">
            {TABS.map(({ href, label, icon: Icon, match }) => {
              const active = match(pathname);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[10.5px] ${active ? 'font-bold text-[#008044]' : 'font-semibold text-[#6B6F6C]'}`}
                >
                  <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
                  {label}
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </PartnerContext.Provider>
  );
}
