import type { ReactNode } from 'react';
import HomeHeader from '@/components/home/HomeHeader';
import SiteFooter from '@/components/home/SiteFooter';
import { COMPANY, OPERATED_BY, POLICY_UPDATED } from '@/config/company';

export interface LegalSection {
  title: string;
  body: ReactNode;
}

/** Shared layout for policy pages: readable on phones, in the Pixora brand. */
export default function LegalPage({ eyebrow, title, intro, sections, showContact = true }: {
  eyebrow: string;
  title: string;
  intro: ReactNode;
  sections: LegalSection[];
  showContact?: boolean;
}) {
  return (
    <div className="pxb" style={{ background: '#fff', minHeight: '100vh' }}>
      <HomeHeader />
      <main className="pxl">
        <header className="pxl-head">
          <span className="pxb-eb">{eyebrow}</span>
          <h1 className="pxl-h1">{title}</h1>
          <p className="pxl-intro">{intro}</p>
          <p className="pxl-meta">Last updated {POLICY_UPDATED} · {OPERATED_BY}.</p>
        </header>

        <nav className="pxl-toc" aria-label="On this page">
          {sections.map((s, i) => <a key={s.title} href={`#s${i + 1}`}>{i + 1}. {s.title}</a>)}
        </nav>

        {sections.map((s, i) => (
          <section key={s.title} id={`s${i + 1}`} className="pxl-sec">
            <h2><span>{i + 1}</span>{s.title}</h2>
            <div className="pxl-body">{s.body}</div>
          </section>
        ))}

        {showContact && (
          <aside className="pxl-contact">
            <b>Questions?</b>
            <p>{COMPANY.legalName} (owner: {COMPANY.legalOwner}), {COMPANY.city}{COMPANY.address ? ` · ${COMPANY.address}` : ''}</p>
            <div>
              <a href={COMPANY.phoneHref}>{COMPANY.phone}</a>
              <a href={COMPANY.whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp</a>
              <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>
            </div>
          </aside>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
