'use client';

import { useEffect, useRef, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutGrid, LogOut, Search, X } from 'lucide-react';
import { PixoraLogo, PixoraMark } from '@/components/brand/PixoraBrand';

type Icon = ComponentType<{ className?: string }>;

export interface StaffNavItem {
  href: string;
  label: string;
  icon: Icon;
  /** Match the path exactly instead of as a prefix. */
  exact?: boolean;
}

export interface StaffNavGroup {
  title: string;
  items: StaffNavItem[];
}

interface StaffShellProps {
  portal: 'Admin' | 'Sales';
  homeHref: string;
  groups: StaffNavGroup[];
  /** Up to four items shown in the phone tab bar; everything else sits under More. */
  tabs: StaffNavItem[];
  identity: { name: string; detail: string };
  links?: StaffNavItem[];
  searchPlaceholder: string;
  onSearch: (query: string) => void;
  onSignOut: () => void;
  sideNote?: ReactNode;
  children: ReactNode;
}

const isActive = (pathname: string, item: StaffNavItem) =>
  item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

/** Shared mobile-first frame for the admin console and the sales portal. */
export default function StaffShell({ portal, homeHref, groups, tabs, identity, links = [], searchPlaceholder, onSearch, onSignOut, sideNote, children }: StaffShellProps) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const contentRef = useRef<HTMLElement>(null);

  const allItems = groups.flatMap((group) => group.items);
  // Longest matching link wins, so /sales/team beats /sales.
  const current = [...allItems].filter((item) => isActive(pathname, item) || pathname === item.href).sort((a, b) => b.href.length - a.href.length)[0];
  const activeHref = current?.href;
  const tabActive = tabs.some((tab) => tab.href === activeHref);

  // Close any open sheet or menu when the page changes (adjusting state during render, no effect needed).
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setMoreOpen(false);
    setUserOpen(false);
    setSearchOpen(false);
  }

  // Phones: wide tables become cards. Each cell gets its column name so the card can show it.
  useEffect(() => {
    const root = contentRef.current;
    if (!root) return;
    let frame = 0;
    const label = () => {
      frame = 0;
      root.querySelectorAll('table').forEach((table) => {
        const heads = Array.from(table.querySelectorAll('thead tr:last-child th')).map((th) => (th.textContent || '').replace(/\s+/g, ' ').trim());
        if (!heads.length) return;
        table.querySelectorAll('tbody tr').forEach((row) => {
          let column = 0;
          Array.from(row.children).forEach((cell) => {
            const span = (cell as HTMLTableCellElement).colSpan || 1;
            if (span === 1 && heads[column] && !cell.hasAttribute('data-label')) cell.setAttribute('data-label', heads[column]);
            column += span;
          });
        });
      });
    };
    label();
    const observer = new MutationObserver(() => { if (!frame) frame = requestAnimationFrame(label); });
    observer.observe(root, { childList: true, subtree: true });
    return () => { observer.disconnect(); if (frame) cancelAnimationFrame(frame); };
  }, []);

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const value = query.trim();
    if (!value) return;
    setSearchOpen(false);
    onSearch(value);
  };

  const signOut = () => { setUserOpen(false); onSignOut(); };
  const initial = (identity.name || identity.detail || portal).slice(0, 1).toUpperCase();

  return (
    <div className="pxb pxp pxs">
      <aside className="pxp-side">
        <Link href={homeHref} className="pxp-side-logo" aria-label={`Pixora ${portal} home`}>
          <PixoraLogo size={28} />
          <span className="pxs-badge">{portal}</span>
        </Link>
        <nav aria-label={`${portal} navigation`}>
          {groups.map((group) => (
            <div key={group.title} className="pxs-group">
              <p className="pxs-group-t">{group.title}</p>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <Link key={item.href} href={item.href} className="pxp-nav" data-on={item.href === activeHref ? '' : undefined} aria-current={item.href === activeHref ? 'page' : undefined}>
                    <Icon />{item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="pxp-side-foot">
          {sideNote}
          {links.map((item) => {
            const Icon = item.icon;
            return <Link key={item.href} href={item.href} className="pxp-nav"><Icon />{item.label}</Link>;
          })}
          <div className="pxs-me">
            <span className="pxp-ava">{initial}</span>
            <span className="pxs-me-t"><b>{identity.name}</b><small>{identity.detail}</small></span>
            <button type="button" onClick={signOut} className="pxs-out" aria-label="Sign out" title="Sign out"><LogOut /></button>
          </div>
        </div>
      </aside>

      <div className="pxp-main">
        <header className="pxp-top">
          <Link href={homeHref} className="pxs-mhead pxp-mobile-only" aria-label={`Pixora ${portal} home`}>
            <PixoraMark size={34} sparkle={false} />
            <span><small>Pixora {portal}</small><b>{current?.label || portal}</b></span>
          </Link>
          <div className="pxp-title">
            <b>{current?.label || portal}</b>
          </div>
          <div className="pxp-acts">
            <form onSubmit={submitSearch} className="pxs-search" role="search">
              <Search aria-hidden="true" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={searchPlaceholder} aria-label={searchPlaceholder} />
            </form>
            <button type="button" className="pxp-ib pxs-search-btn" onClick={() => setSearchOpen(true)} aria-label="Search"><Search className="h-[18px] w-[18px]" /></button>
            <div className="pxp-pop-wrap">
              <button type="button" className="pxp-ava pxs-ava-btn" onClick={() => setUserOpen((open) => !open)} aria-label="Account menu" aria-expanded={userOpen}>{initial}</button>
              {userOpen && (
                <>
                  <button type="button" className="fixed inset-0 z-50 cursor-default" aria-label="Close menu" onClick={() => setUserOpen(false)} />
                  <div className="pxp-pop" role="menu">
                    <div className="pxp-pop-h"><b>{identity.name}</b><small>{identity.detail}</small></div>
                    <div className="pt-1.5">
                      {links.map((item) => {
                        const Icon = item.icon;
                        return <Link key={item.href} href={item.href} className="pxp-pop-item" role="menuitem"><Icon />{item.label}</Link>;
                      })}
                      <button type="button" onClick={signOut} className="pxp-pop-item danger" role="menuitem"><LogOut />Sign out</button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main ref={contentRef} className="pxp-content pxstaff-content">{children}</main>

        <nav className="pxp-tabs" aria-label={`${portal} tabs`}>
          {tabs.slice(0, 4).map((tab) => {
            const Icon = tab.icon;
            const on = tab.href === activeHref;
            return (
              <Link key={tab.href} href={tab.href} className="pxp-tab" data-on={on ? '' : undefined} aria-current={on ? 'page' : undefined}>
                <span><Icon /></span>{tab.label}
              </Link>
            );
          })}
          <button type="button" className="pxp-tab" data-on={!tabActive && activeHref ? '' : undefined} onClick={() => setMoreOpen(true)} aria-haspopup="dialog">
            <span><LayoutGrid /></span>More
          </button>
        </nav>
      </div>

      {moreOpen && (
        <>
          <button type="button" className="pxp-sheet-bg" aria-label="Close menu" onClick={() => setMoreOpen(false)} />
          <div className="pxp-sheet" role="dialog" aria-label={`All ${portal.toLowerCase()} pages`}>
            <div className="pxp-grab" />
            {groups.map((group) => (
              <div key={group.title} className="pxs-sheet-group">
                <h3>{group.title}</h3>
                <div className="pxp-grid">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link key={item.href} href={item.href} className="pxp-tile" data-on={item.href === activeHref ? '' : undefined} onClick={() => setMoreOpen(false)}>
                        <Icon />{item.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
            <div className="pxs-sheet-links">
              {links.map((item) => {
                const Icon = item.icon;
                return <Link key={item.href} href={item.href} className="pxp-pop-item" onClick={() => setMoreOpen(false)}><Icon />{item.label}</Link>;
              })}
              <button type="button" onClick={signOut} className="pxp-pop-item danger"><LogOut />Sign out</button>
            </div>
          </div>
        </>
      )}

      {searchOpen && (
        <>
          <button type="button" className="pxp-sheet-bg" aria-label="Close search" onClick={() => setSearchOpen(false)} />
          <div className="pxs-search-sheet" role="dialog" aria-label="Search">
            <form onSubmit={submitSearch} className="pxs-search pxs-search-big" role="search">
              <Search aria-hidden="true" />
              <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder={searchPlaceholder} aria-label={searchPlaceholder} enterKeyHint="search" />
              <button type="button" onClick={() => setSearchOpen(false)} aria-label="Close search"><X /></button>
            </form>
            <p>Press search on your keyboard to see results.</p>
          </div>
        </>
      )}
    </div>
  );
}
