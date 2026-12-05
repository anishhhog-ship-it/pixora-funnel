'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowUpRight, PixoraLogo } from '@/components/brand/PixoraBrand';

const NAV = [
  { href: '/#features', label: 'Features' },
  { href: '/#how', label: 'How it works' },
  { href: '/#pricing', label: 'Pricing' },
  { href: '/#faq', label: 'FAQ' },
  { href: '/about', label: 'About' },
  { href: '/download', label: 'App' },
];

export default function HomeHeader() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header style={{ position: 'sticky', top: 0, zIndex: 50, background: 'rgba(255,255,255,.85)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', borderBottom: '1px solid var(--pxb-hair)' }}>
      <div className="pxb-wrap" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, paddingTop: 12, paddingBottom: 12 }}>
        <Link href="/" aria-label="Pixora Funnel home" style={{ textDecoration: 'none' }}>
          <PixoraLogo size={36} />
        </Link>
        <nav aria-label="Main" className="pxb-hide-sm" style={{ display: 'flex', gap: 30, fontSize: 15 }}>
          {NAV.map((item) => (
            <a key={item.href} href={item.href} style={{ color: '#2a302c', textDecoration: 'none' }}>{item.label}</a>
          ))}
        </nav>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Link href="/login" className="pxb-btn pxb-btn-w pxb-hide-sm" style={{ padding: '12px 18px', fontSize: 15 }}>Log in</Link>
          <Link href="/onboarding" className="pxb-btn pxb-btn-k pxb-hide-sm" style={{ fontSize: 15, padding: '7px 7px 7px 16px' }}>
            Create free preview<span className="pxb-chip" style={{ width: 30, height: 30 }}><ArrowUpRight /></span>
          </Link>
          <button
            type="button"
            className="pxb-only-sm"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="pxb-mobile-menu"
            onClick={() => setOpen((v) => !v)}
            style={{ width: 44, height: 44, borderRadius: 12, border: '1px solid var(--pxb-hair)', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>
      {open ? (
        <div id="pxb-mobile-menu" className="pxb-only-sm" style={{ borderTop: '1px solid var(--pxb-hair)', background: '#fff', padding: '8px 18px 18px' }}>
          <nav aria-label="Mobile" style={{ display: 'flex', flexDirection: 'column' }}>
            {NAV.map((item) => (
              <a key={item.href} href={item.href} onClick={() => setOpen(false)} style={{ color: '#000', textDecoration: 'none', fontSize: 18, padding: '14px 2px', borderBottom: '1px solid var(--pxb-hair)' }}>{item.label}</a>
            ))}
          </nav>
          <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
            <Link href="/login" className="pxb-btn pxb-btn-w" style={{ flex: 1, justifyContent: 'center' }}>Log in</Link>
            <Link href="/onboarding" className="pxb-btn pxb-btn-k" style={{ flex: 1.4, justifyContent: 'space-between' }}>Free preview<span className="pxb-chip"><ArrowUpRight /></span></Link>
          </div>
        </div>
      ) : null}
    </header>
  );
}
