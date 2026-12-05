import type { Metadata } from 'next';
import Link from 'next/link';
import HomeHeader from '@/components/home/HomeHeader';
import SiteFooter from '@/components/home/SiteFooter';
import { ArrowUpRight, CheckIcon, WhatsAppIcon } from '@/components/brand/PixoraBrand';
import { COMPANY } from '@/config/company';

export const metadata: Metadata = {
  title: 'Partner program for agencies',
  description: 'Marketing agencies earn 10% to 15% on every Pixora Funnel sale they bring, with a ₹1,000 ad fund to start and monthly payouts.',
};

const APPLY = `https://wa.me/919257378047?text=${encodeURIComponent('Hi Pixora, I run a marketing agency and want to join the partner program. Agency name: , City: ')}`;

const STEPS = [
  { t: 'Get your partner link', b: 'Once approved, you get your own tracked links and a partner dashboard on your phone.' },
  { t: 'Run ads for local businesses', b: 'Promote Pixora Funnel on Meta or anywhere you like. We give you a ₹1,000 ad fund to start.' },
  { t: 'They sign up and pay once', b: 'Anyone who signs up within 30 days of your link and pays within 30 days counts as yours.' },
  { t: 'You get paid every month', b: 'Commission is approved after a 14-day hold and paid by bank transfer around the 15th of the next month.' },
];

const TIERS = [
  { range: 'Sales 1 to 20', rate: '10%' },
  { range: 'Sales 21 to 50', rate: '12%' },
  { range: 'Sales 51+', rate: '15%' },
];

export default function PartnerProgramPage() {
  return (
    <div className="pxb" style={{ background: '#fff', minHeight: '100vh' }}>
      <HomeHeader />
      <main className="pxb-wrap" style={{ paddingBottom: 24 }}>
        <section className="pxa-hero" style={{ textAlign: 'left', maxWidth: 760 }}>
          <span className="pxb-eb">Partner program</span>
          <h1>Grow local businesses. Earn on every sale.</h1>
          <p style={{ marginLeft: 0 }}>For marketing agencies: bring businesses to {COMPANY.product} and earn up to 15% of every sale, with a ₹1,000 ad fund to get started and a partner dashboard to track everything.</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 22 }}>
            <a href={APPLY} target="_blank" rel="noopener noreferrer" className="pxb-btn pxb-btn-k">Apply on WhatsApp<span className="pxb-chip"><WhatsAppIcon size={18} /></span></a>
            <Link href="/login?redirect=/partners" className="pxb-btn pxb-btn-w">Partner log in</Link>
          </div>
        </section>

        <section aria-labelledby="pp-how" style={{ marginTop: 44 }}>
          <h2 id="pp-how" className="pxb-h2">How it works</h2>
          <div className="pxa-values">
            {STEPS.map((s, i) => (
              <div key={s.t} className="pxa-value"><i>{i + 1}</i><b>{s.t}</b><p>{s.b}</p></div>
            ))}
          </div>
        </section>

        <section aria-labelledby="pp-earn" style={{ marginTop: 44 }}>
          <h2 id="pp-earn" className="pxb-h2">What you earn</h2>
          <p className="pxb-lead" style={{ marginTop: 10, maxWidth: 640 }}>A percentage of the software price on each paid sale (before GST, after discounts and refunds). Your rate goes up with the number of sales you make in a calendar month, and earlier sales keep their rate.</p>
          <div className="pxpp-tiers">
            {TIERS.map((t) => (
              <div key={t.range}><b>{t.rate}</b><span>{t.range} in a month</span></div>
            ))}
          </div>
          <ul className="pxpp-list">
            {[
              '₹1,000 ad fund advance for every approved agency. The next ₹1,000 can be unlocked after your first verified sale.',
              'Live partner dashboard: clicks, sign-ups, sales and commission.',
              'Monthly statement with GST and TDS shown clearly.',
              'No cost to join.',
            ].map((t) => <li key={t}><CheckIcon size={16} />{t}</li>)}
          </ul>
        </section>

        <section className="pxl-contact" style={{ marginTop: 44 }}>
          <b>Ready to partner with us?</b>
          <p>Tell us your agency name and city on WhatsApp. We will review your application and set up your partner account.</p>
          <div>
            <a href={APPLY} target="_blank" rel="noopener noreferrer">Apply on WhatsApp</a>
            <a href={`mailto:${COMPANY.email}?subject=${encodeURIComponent('Partner program application')}`}>{COMPANY.email}</a>
          </div>
        </section>

        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 28 }}>
          <Link href="/" className="pxb-btn pxb-btn-w">See what your clients get<ArrowUpRight /></Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
