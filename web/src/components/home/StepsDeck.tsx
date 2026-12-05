'use client';

import Image from 'next/image';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { CheckIcon, GoogleG, StarIcon } from '@/components/brand/PixoraBrand';
import { DEMO_REVIEW_URL, PhoneFrame } from '@/components/home/Device';

const cssVar = (name: string, value: number) => ({ [name]: value }) as CSSProperties;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

function SignUpScreen() {
  return (
    <div className="pxk-panel">
      <div className="pxk-google"><GoogleG size={16} />Continue with Google</div>
      <div className="pxk-or">or use email</div>
      <small>Email</small>
      <div className="pxk-input pxk-search">owner@chaicorner.in<i className="pxk-caret" /></div>
      <div className="pxk-btn">Create account</div>
    </div>
  );
}

function FindScreen() {
  return (
    <div className="pxk-panel">
      <small>Your Google Maps link</small>
      <div className="pxk-input pxk-search">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></svg>
        <span className="pxk-url">maps.app.goo.gl/x7QpL2</span>
        <span className="pxk-paste">Paste</span>
      </div>
      <div className="pxk-result pxk-hit">
        <span className="pxk-pin"><GoogleG size={14} /></span>
        <span><b>The Chai Corner</b><small>Jaipur</small></span>
        <em><CheckIcon size={12} />Found</em>
      </div>
      <div className="pxk-linked"><CheckIcon size={13} />Google review link connected</div>
    </div>
  );
}

function PreviewScreen() {
  return (
    <div className="pxk-preview">
      <PhoneFrame width={142} height={290} lightStatus className="pxk-phone">
        <div className="pxh-mp-cover"><Image src="/categories/cafe-mobile.webp" alt="" fill sizes="150px" /></div>
        <div className="pxh-mp-sheet">
          <div className="pxh-mp-biz"><span className="pxs-logo">TC</span><span><b>The Chai Corner</b><small>Café</small></span></div>
          <div className="pxh-mp-card"><GoogleG size={14} /><b>How was your visit?</b><span className="pxh-stars">{[0, 1, 2, 3, 4].map((i) => <StarIcon key={i} size={15} filled={false} />)}</span></div>
        </div>
      </PhoneFrame>
      <div className="pxk-qrcard">
        <small>Your QR is ready</small>
        <div className="pxk-qr"><QRCodeSVG value={DEMO_REVIEW_URL} size={78} level="M" marginSize={0} /></div>
        <span className="pxk-dl">Download PDF</span>
      </div>
    </div>
  );
}

function PayScreen({ price }: { price: string }) {
  return (
    <div className="pxk-panel pxk-pay">
      <div className="pxk-pay-head"><span><small>Pixora Funnel</small><b>Lifetime software</b></span><strong>{price}</strong></div>
      <div className="pxk-methods">
        <span className="on"><i />UPI</span>
        <span><i />Cards</span>
        <span><i />Net banking</span>
      </div>
      <div className="pxk-btn">Pay {price}</div>
      <div className="pxk-live"><span className="pxk-live-dot"><CheckIcon size={14} /></span><span><b>Payment received</b><small>Your review page is live</small></span></div>
    </div>
  );
}

/**
 * How it works, as a stack of cards. Each card sticks below the header and the
 * next one slides up over it; the card underneath shrinks back and dims. Its
 * small screen plays once the card arrives.
 *
 * Progress comes from one scroll listener (CSS scroll timelines are missing in
 * the in-app browsers many visitors use). With reduced motion the cards still
 * stack but nothing scales or animates.
 */
export default function StepsDeck({ softwarePriceInr }: { softwarePriceInr: number }) {
  const listRef = useRef<HTMLOListElement>(null);
  const price = `₹${softwarePriceInr.toLocaleString('en-IN')}`;

  const steps: Array<{ t: string; b: string; ui: ReactNode; tone: string }> = [
    { t: 'Sign up in seconds', b: 'Continue with Google or use your email. No card needed.', ui: <SignUpScreen />, tone: 'white' },
    { t: 'Connect your Google listing', b: 'Copy your business link from Google Maps and paste it. We set up your review link.', ui: <FindScreen />, tone: 'mint' },
    { t: 'See your free preview', b: 'Your branded page and QR are ready to check before you pay anything.', ui: <PreviewScreen />, tone: 'dark' },
    { t: 'Pay once, go live', b: 'Secure checkout through Cashfree. Your link and QR keep working for life.', ui: <PayScreen price={price} />, tone: 'lime' },
  ];

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const cards = Array.from(list.children) as HTMLElement[];
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let tops: number[] = [];
    let frame = 0;

    const measure = () => { tops = cards.map((card) => parseFloat(getComputedStyle(card).top) || 0); };
    const paint = () => {
      frame = 0;
      const vh = window.innerHeight;
      cards.forEach((card, i) => {
        const rect = card.getBoundingClientRect();
        if (rect.top < vh * 0.72) card.dataset.on = 'true';
        const next = cards[i + 1];
        if (!next || reduce) return;
        const covered = clamp(1 - (next.getBoundingClientRect().top - tops[i + 1]) / (rect.height || 1));
        card.style.setProperty('--cover', covered.toFixed(3));
      });
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(paint); };
    const onResize = () => { measure(); schedule(); };

    measure();
    paint();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <ol ref={listRef} className="pxk-deck">
      {steps.map((step, i) => (
        <li key={step.t} className={`pxk-card pxk-${step.tone}`} style={cssVar('--n', i)}>
          <div className="pxk-text">
            <span className="pxk-step">Step {i + 1} of 4</span>
            <h3>{step.t}</h3>
            <p>{step.b}</p>
          </div>
          <div className="pxk-ui" aria-hidden="true">{step.ui}</div>
          <span className="pxk-num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
        </li>
      ))}
    </ol>
  );
}
