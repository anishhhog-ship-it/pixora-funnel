import type { Metadata } from 'next';
import Link from 'next/link';
import HomeHeader from '@/components/home/HomeHeader';
import SiteFooter from '@/components/home/SiteFooter';
import { ArrowUpRight } from '@/components/brand/PixoraBrand';

const URL = 'https://funnel.pixoraautomations.com/blog/what-is-a-review-funnel';
const TITLE = 'What is a review page, and how does it work?';
const DESCRIPTION = 'How a QR or NFC review page helps customers leave a Google review.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: { title: TITLE, description: DESCRIPTION, url: URL, type: 'article' },
};

const SECTIONS = [
  { h: 'What it is', p: 'A review page is a short, branded page that opens when a customer scans your QR code or taps your NFC card. It takes them to your Google review box without searching for your business.' },
  { h: 'How it works', p: 'The customer scans, rates the visit and picks a topic. A suggested review appears, which they can edit and copy. Google opens, they choose their stars, paste and post. Nothing is posted for them.' },
  { h: 'QR code or NFC card', p: 'A QR code works with almost every phone camera and is easy to print. An NFC card opens the page with a tap on phones that support it. Many shops use both.' },
  { h: 'Getting started', p: 'Find your business on Google, check your page and QR, then place the QR where customers pay or wait. Reply to the reviews you receive, good and bad.' },
];

export default function ReviewGuidePage() {
  return (
    <div className="pxb" style={{ background: '#fff', minHeight: '100vh' }}>
      <HomeHeader />
      <main className="pxb-wrap" style={{ maxWidth: 760, paddingTop: 56, paddingBottom: 24 }}>
        <h1 style={{ margin: 0, fontWeight: 500, fontSize: 'clamp(38px, 7vw, 60px)', lineHeight: 1.04, letterSpacing: '-.045em' }}>{TITLE}</h1>
        <p className="pxb-lead" style={{ marginTop: 18 }}>{DESCRIPTION}</p>
        {SECTIONS.map((section) => (
          <section key={section.h} style={{ marginTop: 40 }}>
            <h2 style={{ margin: 0, fontSize: 26, fontWeight: 500, letterSpacing: '-.03em' }}>{section.h}</h2>
            <p className="pxb-lead" style={{ marginTop: 10 }}>{section.p}</p>
          </section>
        ))}
        <Link href="/onboarding" className="pxb-btn pxb-btn-k" style={{ marginTop: 48 }}>Create free preview<span className="pxb-chip"><ArrowUpRight /></span></Link>
      </main>
      <SiteFooter />
    </div>
  );
}
