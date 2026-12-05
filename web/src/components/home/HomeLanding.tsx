import Link from 'next/link';
import Image from 'next/image';
import type { CSSProperties, ReactNode } from 'react';
import HomeHeader from '@/components/home/HomeHeader';
import SiteFooter, { WHATSAPP_URL } from '@/components/home/SiteFooter';
import ScrollStory from '@/components/home/ScrollStory';
import StepsDeck from '@/components/home/StepsDeck';
import FounderSection from '@/components/home/FounderSection';
import { CounterStand, PhoneFrame } from '@/components/home/Device';
import { HOME_FAQ, INDUSTRIES } from '@/components/home/homeContent';
import { ArrowUpRight, CheckIcon, GoogleG, NfcWaves, PixoraMark, StarIcon, WhatsAppIcon } from '@/components/brand/PixoraBrand';
import { formatIndianNumber, type PublicStats } from '@/services/publicSiteService';

interface HomeLandingProps {
  stats: PublicStats;
  softwarePriceInr: number;
  nfcPriceInr: number;
}

const cssVar = (name: string, value: string | number) => ({ [name]: value }) as CSSProperties;

function Stars({ size = 16, lit = 5, color }: { size?: number; lit?: number; color?: string }) {
  return <span className="pxh-stars">{[0, 1, 2, 3, 4].map((i) => <StarIcon key={i} size={size} filled={i < lit} color={color} />)}</span>;
}

function SectionHead({ eyebrow, title, lead, id }: { eyebrow: string; title: ReactNode; lead?: ReactNode; id: string }) {
  return (
    <header className="pxh-head">
      <span className="pxh-eb">{eyebrow}</span>
      <h2 id={id} className="pxh-h2">{title}</h2>
      {lead ? <p className="pxh-lead">{lead}</p> : null}
    </header>
  );
}

/* ---------- Works with ---------- */
function WorksWith() {
  const items: Array<[ReactNode, string]> = [
    [<GoogleG key="g" size={16} />, 'Google Maps'],
    [<span key="c" className="pxh-ww-dot" style={{ background: '#6C2BD9' }} />, 'Cashfree payments'],
    [<span key="u" className="pxh-ww-dot" style={{ background: '#F58220' }} />, 'UPI · cards · net banking'],
    [<WhatsAppIcon key="w" size={15} />, 'WhatsApp support'],
    [<NfcWaves key="n" size={16} color="#008044" />, 'NFC tap cards'],
  ];
  return (
    <section className="pxh-works" aria-label="Works with">
      <span className="pxh-works-label">Works with</span>
      <div className="pxh-works-rail">
        {items.map(([icon, label]) => <span key={label} className="pxh-ww">{icon}{label}</span>)}
      </div>
    </section>
  );
}

/* ---------- Numbers ---------- */
function formatCheckedOn(value: string): string {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function Numbers({ stats }: { stats: PublicStats }) {
  const rows = [
    stats.funnelsCreated ? { n: stats.funnelsCreated, label: 'Review pages created' } : null,
    stats.reviewsSent ? { n: stats.reviewsSent, label: 'Customers sent to Google reviews' } : null,
    stats.rankedFirst ? { n: stats.rankedFirst.count, label: 'Businesses ranked #1 locally*' } : null,
  ].filter(Boolean) as Array<{ n: number; label: string }>;
  if (rows.length === 0) return null;
  return (
    <section className="pxh-sec pxh-numbers" aria-labelledby="stats-h">
      <div className="pxb-wrap">
        <h2 id="stats-h" className="pxh-eb pxh-numbers-title">Pixora in numbers</h2>
        <dl className="pxh-stat-row" style={cssVar('--cols', rows.length)}>
          {rows.map((row) => (
            <div key={row.label} className="pxh-stat pxb-rise">
              <dd>{formatIndianNumber(row.n)}+</dd>
              <dt>{row.label}</dt>
            </div>
          ))}
        </dl>
        {stats.rankedFirst ? (
          <p className="pxh-footnote">*Based on Google Maps rank checks for {stats.rankedFirst.search}, last checked {formatCheckedOn(stats.rankedFirst.checkedOn)}. Rankings depend on many factors and can change.</p>
        ) : null}
      </div>
    </section>
  );
}

/* ---------- Features ---------- */
function ReviewPageVisual() {
  return (
    <div className="pxh-vis pxh-vis-phone">
      <PhoneFrame width={168} height={340} lightStatus className="pxh-mini-phone">
        <div className="pxh-mp-cover"><Image src="/categories/cafe-mobile.webp" alt="" fill sizes="170px" /></div>
        <div className="pxh-mp-sheet">
          <div className="pxh-mp-biz"><span className="pxs-logo">TC</span><span><b>The Chai Corner</b><small>Café · Jaipur</small></span></div>
          <div className="pxh-mp-card"><GoogleG size={16} /><b>How was your visit?</b><Stars size={19} lit={4} /></div>
        </div>
      </PhoneFrame>
    </div>
  );
}

function NfcCard({ className = '' }: { className?: string }) {
  return (
    <div className={`pxh-nfc ${className}`} aria-hidden="true">
      <div className="pxh-nfc-top"><span className="pxh-nfc-brand"><PixoraMark size={18} sparkle={false} />The Chai Corner</span><NfcWaves size={20} color="#CEF993" /></div>
      <div><small>Tap your phone here</small><b>Review us on Google</b></div>
    </div>
  );
}

function SuggestedVisual() {
  return (
    <div className="pxh-vis">
      <div className="pxh-ui">
        <small className="pxh-ui-k">What did you like?</small>
        <div className="pxh-chips"><span className="on">Masala chai</span><span className="on">Service</span><span>Seating</span></div>
        <div className="pxh-ready"><small>Your review is ready</small><p>Best masala chai near the market. Quick service too!</p></div>
      </div>
    </div>
  );
}

function InboxVisual() {
  const rows = [
    { r: 2, t: 'Waited 25 minutes for our order', when: '2h' },
    { r: 3, t: 'Music was too loud near the window', when: 'Yesterday' },
  ];
  return (
    <div className="pxh-vis">
      <div className="pxh-ui pxh-inbox">
        <small className="pxh-ui-k">Private feedback</small>
        {rows.map((row) => (
          <div key={row.t} className="pxh-inbox-row">
            <span className="pxh-inbox-r">{row.r}★</span>
            <span className="pxh-inbox-t">{row.t}<small>{row.when}</small></span>
            <span className="pxh-inbox-btn">Reply</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function AnalyticsVisual() {
  const bars = [38, 52, 44, 66, 58, 92, 80];
  return (
    <div className="pxh-vis">
      <div className="pxh-ui pxh-chart">
        <div className="pxh-chart-head"><small className="pxh-ui-k">Scans this week</small><span className="pxh-sample">Sample</span></div>
        <div className="pxh-bars">
          {bars.map((h, i) => <span key={i} style={cssVar('--h', `${h}%`)}><i /><small>{'MTWTFSS'[i]}</small></span>)}
        </div>
      </div>
    </div>
  );
}

function MenuVisual() {
  const items: Array<[string, string]> = [['Masala chai', '₹30'], ['Bun maska', '₹45'], ['Veg sandwich', '₹90']];
  return (
    <div className="pxh-vis">
      <div className="pxh-ui pxh-menu">
        <small className="pxh-ui-k">Menu</small>
        {items.map(([name, price]) => <div key={name} className="pxh-menu-row"><span>{name}</span><i /><b>{price}</b></div>)}
      </div>
    </div>
  );
}

function Features() {
  const cards: Array<{ t: string; b: string; vis: ReactNode; wide?: boolean }> = [
    { t: 'Your own review page', b: 'Branded for your business. Opens instantly from a QR scan or an NFC tap.', vis: <ReviewPageVisual />, wide: true },
    { t: 'NFC tap card', b: 'Customers tap their phone on the card. No camera needed.', vis: <div className="pxh-vis pxh-vis-nfc"><NfcCard /></div> },
    { t: 'Suggested reviews', b: 'Customers pick a topic and get a review to edit before posting.', vis: <SuggestedVisual /> },
    { t: 'Private feedback', b: 'Ratings of 1 to 3 stars come to you privately, so you can fix problems fast.', vis: <InboxVisual /> },
    { t: 'Scan analytics', b: 'See scans, ratings and Google taps for every QR and card.', vis: <AnalyticsVisual /> },
    { t: 'Menu or price list', b: 'Keep your menu or price list online, on the same page.', vis: <MenuVisual /> },
  ];
  return (
    <section id="features" className="pxh-sec" aria-labelledby="features-h">
      <div className="pxb-wrap">
        <SectionHead id="features-h" eyebrow="Everything in one page" title={<>Built for the counter,<br />not the IT team.</>} lead="No app for your customers and no setup for you. Just a page that works." />
      </div>
      <div className="pxh-rail-wrap">
        <ul className="pxh-features">
          {cards.map((card) => (
            <li key={card.t} className={`pxh-card pxh-feature${card.wide ? ' pxh-wide' : ''}`}>
              {card.vis}
              <div className="pxh-feature-text"><h3>{card.t}</h3><p>{card.b}</p></div>
            </li>
          ))}
        </ul>
      </div>
      <p className="pxh-soon">Coming soon: AI-drafted replies to your Google reviews.</p>
    </section>
  );
}

/* ---------- Industries ---------- */
function IndustryPhone({ photo, name, type, question, className }: { photo: string; name: string; type: string; question: string; className: string }) {
  return (
    <PhoneFrame width={196} height={400} lightStatus className={`pxh-ind-phone ${className}`}>
      <div className="pxh-mp-cover pxh-ind-cover"><Image src={photo} alt="" fill sizes="200px" /></div>
      <div className="pxh-mp-sheet">
        <div className="pxh-mp-biz"><span className="pxs-logo">{name.split(' ').map((w) => w[0]).join('').slice(0, 2)}</span><span><b>{name}</b><small>{type}</small></span></div>
        <div className="pxh-mp-card"><GoogleG size={16} /><b>{question}</b><Stars size={20} lit={5} /></div>
      </div>
    </PhoneFrame>
  );
}

function Industries() {
  return (
    <section className="pxh-sec pxh-alt" aria-labelledby="industries-h">
      <div className="pxb-wrap pxh-split">
        <div className="pxh-split-text">
          <span className="pxh-eb">For every business</span>
          <h2 id="industries-h" className="pxh-h2">A page that feels like your shop.</h2>
          <p className="pxh-lead">Each category gets its own photos, questions and topics, so customers know they are in the right place.</p>
          <ul className="pxh-tags">{INDUSTRIES.map((name) => <li key={name}>{name}</li>)}</ul>
          <Link href="/onboarding" className="pxb-btn pxb-btn-k">Build yours free<span className="pxb-chip"><ArrowUpRight /></span></Link>
        </div>
        <div className="pxh-fan" aria-hidden="true">
          <IndustryPhone className="pxh-fan-l" photo="/categories/salon-mobile.webp" name="Glow Studio" type="Salon" question="How is your new look?" />
          <IndustryPhone className="pxh-fan-r" photo="/categories/clinic-mobile.webp" name="City Care Clinic" type="Clinic" question="How was your visit?" />
          <IndustryPhone className="pxh-fan-c" photo="/categories/cafe-mobile.webp" name="The Chai Corner" type="Café" question="How was your chai?" />
        </div>
      </div>
    </section>
  );
}

/* ---------- How it works ---------- */
function Steps({ softwarePriceInr }: { softwarePriceInr: number }) {
  return (
    <section id="how" className="pxh-sec pxh-how" aria-labelledby="how-h">
      <div className="pxb-wrap">
        <SectionHead id="how-h" eyebrow="How it works" title="Live in minutes." lead="Four steps, all on your phone." />
        <StepsDeck softwarePriceInr={softwarePriceInr} />
      </div>
    </section>
  );
}

/* ---------- Pricing ---------- */
function Pricing({ softwarePriceInr, nfcPriceInr }: { softwarePriceInr: number; nfcPriceInr: number }) {
  const list = (items: string[]) => <ul className="pxh-list">{items.map((f) => <li key={f}><CheckIcon size={15} />{f}</li>)}</ul>;
  return (
    <section id="pricing" className="pxh-sec pxh-alt" aria-labelledby="pricing-h">
      <div className="pxb-wrap">
        <SectionHead id="pricing-h" eyebrow="Pricing" title="One payment. Yours for life." lead="Build and check your page free. No monthly fees, ever." />
        <div className="pxh-plans">
          <article className="pxh-card pxh-plan">
            <h3>Lifetime software</h3>
            <p className="pxh-plan-sub">QR review page, no card</p>
            <div className="pxh-price"><b>₹{formatIndianNumber(softwarePriceInr)}</b><span>one-time</span></div>
            {list(['Branded QR review page', 'Google review link set up for you', 'Digital menu or price list', 'Owner dashboard and scan analytics', 'WhatsApp and email support'])}
            <Link href="/onboarding" className="pxb-btn pxb-btn-w pxh-plan-cta">Start with a free preview</Link>
          </article>
          <article className="pxh-plan pxh-plan-dark">
            <NfcCard className="pxh-plan-nfc" />
            <span className="pxh-plan-tag">Includes NFC card</span>
            <h3>Lifetime + NFC card</h3>
            <p className="pxh-plan-sub">Card delivered to your door</p>
            <div className="pxh-price"><b>₹{formatIndianNumber(nfcPriceInr)}</b><span>one-time</span></div>
            {list(['Everything in lifetime software', 'Branded NFC tap-to-review card', 'Free doorstep delivery across India', 'Priority WhatsApp setup help'])}
            <Link href="/onboarding" className="pxb-btn pxh-plan-cta pxh-btn-lime">Start with a free preview<span className="pxb-chip"><ArrowUpRight /></span></Link>
          </article>
        </div>
        <p className="pxh-secure">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
          Secure checkout through Cashfree · UPI, cards and net banking
        </p>
      </div>
    </section>
  );
}

/* ---------- FAQ ---------- */
function Faq() {
  return (
    <section id="faq" className="pxh-sec" aria-labelledby="faq-h">
      <div className="pxb-wrap pxh-faq">
        <div className="pxh-faq-head">
          <span className="pxh-eb">FAQ</span>
          <h2 id="faq-h" className="pxh-h2">Questions, answered.</h2>
          <p className="pxh-lead">Still unsure? <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">Message us on WhatsApp</a>.</p>
        </div>
        <div className="pxh-faq-list">
          {HOME_FAQ.map((item, i) => (
            <details key={item.q} open={i === 0}>
              <summary>{item.q}<span className="pxb-plus" aria-hidden="true">+</span></summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- Final call to action ---------- */
function FinalCta() {
  return (
    <section className="pxh-sec pxh-cta-sec" aria-labelledby="cta-h">
      <div className="pxb-wrap">
        <div className="pxh-cta">
          <div className="pxh-cta-text">
            <h2 id="cta-h" className="pxh-h2">Start collecting reviews <span className="pxs-grad">today.</span></h2>
            <p className="pxh-lead">Build your page free. Pay only when you are ready to go live.</p>
            <Link href="/onboarding" className="pxb-btn pxb-btn-k">Create free preview<span className="pxb-chip"><ArrowUpRight /></span></Link>
            <p className="pxh-cta-try">On a computer? Scan the stand to try a live review page.</p>
          </div>
          <div className="pxh-cta-stand"><CounterStand qrSize={112} /></div>
        </div>
      </div>
    </section>
  );
}

export default function HomeLanding({ stats, softwarePriceInr, nfcPriceInr }: HomeLandingProps) {
  return (
    <div className="pxb" style={{ background: '#fff', minHeight: '100vh', overflowX: 'clip' }}>
      <HomeHeader />
      <main id="main-content">
        <ScrollStory />
        <WorksWith />
        <Numbers stats={stats} />
        <Features />
        <Industries />
        <Steps softwarePriceInr={softwarePriceInr} />
        <Pricing softwarePriceInr={softwarePriceInr} nfcPriceInr={nfcPriceInr} />
        <FounderSection />
        <Faq />
        <FinalCta />
      </main>
      <SiteFooter />
      <div className="pxb-sticky-cta">
        <Link href="/onboarding" className="pxb-btn pxb-btn-k" style={{ flex: 1, justifyContent: 'space-between', padding: '7px 7px 7px 16px', fontSize: 15 }}>Create free preview<span className="pxb-chip"><ArrowUpRight /></span></Link>
        <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" aria-label="Chat with Pixora on WhatsApp" style={{ width: 50, borderRadius: 14, background: 'var(--pxb-em)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><WhatsAppIcon /></a>
      </div>
    </div>
  );
}
