import type { Metadata } from 'next';
import Link from 'next/link';
import HomeHeader from '@/components/home/HomeHeader';
import SiteFooter from '@/components/home/SiteFooter';
import { FOUNDER_VISION, FounderAvatar, LinkedInButton } from '@/components/home/founderContent';
import { ArrowUpRight } from '@/components/brand/PixoraBrand';
import { COMPANY } from '@/config/company';

export const metadata: Metadata = {
  title: 'About us',
  description: `${COMPANY.product} is built by ${COMPANY.legalName}, founded by ${COMPANY.founder.name}. Our vision: simple, honest growth tools every local business can afford.`,
};

export default function AboutPage() {
  return (
    <div className="pxb" style={{ background: '#fff', minHeight: '100vh' }}>
      <HomeHeader />
      <main className="pxb-wrap" style={{ paddingBottom: 24 }}>
        <section className="pxa-hero">
          <span className="pxb-eb">About {COMPANY.legalName}</span>
          <h1>Growth tools every local business can afford.</h1>
          <p>{COMPANY.product} turns happy customers into Google reviews with one scan, for a one-time price.</p>
          <div className="pxa-sign">
            <FounderAvatar size={112} />
            <b>{COMPANY.founder.name}</b>
            <small>{COMPANY.founder.role}</small>
            <LinkedInButton />
          </div>
        </section>

        <section className="pxa-story" aria-label="Founder's note">
          <p>I started {COMPANY.legalName} with one belief: a local business in India should be able to use the same growth tools as big brands, without monthly bills it cannot predict.</p>
          <p>Most shop owners have happy customers who would gladly leave a Google review. They just never get a simple moment to do it. {COMPANY.product} makes that moment one scan long: the customer taps the stars, picks what they liked, and posts from their own Google account.</p>
          <p>We keep it a one-time price because we built it to run lean. No subscriptions, no paid add-ons hiding behind the next screen. You pay once, your page and QR keep working, and we keep improving the product for everyone.</p>
          <p>— {COMPANY.founder.name}</p>
        </section>

        <section aria-labelledby="pxa-vision">
          <h2 id="pxa-vision" className="pxb-h2" style={{ marginTop: 48, textAlign: 'center' }}>Our vision</h2>
          <div className="pxa-values">
            {FOUNDER_VISION.map((v, i) => (
              <div key={v.key} className="pxa-value">
                <i>{i + 1}</i>
                <b>{v.title}</b>
                <p>{v.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="pxa-contact" style={{ marginTop: 48 }}>
          <h2 id="pxa-contact" className="pxb-h2" style={{ textAlign: 'center' }}>Talk to us</h2>
          <div className="pxa-cards">
            <a className="pxa-card" href={COMPANY.whatsapp} target="_blank" rel="noopener noreferrer"><span>💬</span><span><b>WhatsApp</b><small>{COMPANY.phone}</small></span></a>
            <a className="pxa-card" href={`mailto:${COMPANY.email}`}><span>✉️</span><span><b>Email</b><small>{COMPANY.email}</small></span></a>
            <a className="pxa-card" href={COMPANY.phoneHref}><span>📞</span><span><b>Call</b><small>{COMPANY.phone}</small></span></a>
            <div className="pxa-card"><span>📍</span><span><b>{COMPANY.legalName}</b><small>Owned by {COMPANY.legalOwner} · {COMPANY.address || COMPANY.city}</small></span></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 28 }}>
            <Link href="/onboarding" className="pxb-btn pxb-btn-k">Create your free preview<span className="pxb-chip"><ArrowUpRight /></span></Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
