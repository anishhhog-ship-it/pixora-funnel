'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, type CSSProperties } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowUpRight, CheckIcon, GoogleG, StarIcon } from '@/components/brand/PixoraBrand';
import { CounterStand, DEMO_REVIEW_URL as DEMO_URL, StatusBar } from '@/components/home/Device';

const BEATS = [
  { word: 'Scan.', line: 'Your customer scans the QR on your counter.' },
  { word: 'Rate.', line: 'Your page opens. They tap the stars.' },
  { word: 'Pick.', line: 'They pick a topic. A review appears to edit.' },
  { word: 'Posted.', line: 'Their review is live on Google.' },
];
const REVIEW = 'Best masala chai near the market. Quick service too!'.split(' ');
/** Scroll distance (in beats) during which the headline is shown instead of the captions. */
const INTRO_END = 0.3;
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const cssVar = (name: string, value: number) => ({ [name]: value }) as CSSProperties;

/**
 * The hero and the story are one pinned scene. The first screen shows the
 * headline with the phone already pointed at the counter stand; scrolling
 * replaces the headline with Scan, Rate, Pick and Posted.
 *
 * Progress is written to CSS variables from one scroll listener instead of CSS
 * scroll timelines, which the in-app browsers on older phones do not support.
 * With reduced motion the CSS shows the headline, all four captions and the
 * finished scene.
 */
export default function ScrollStory() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;

    const paint = () => {
      frame = 0;
      const rect = el.getBoundingClientRect();
      const travel = rect.height - window.innerHeight;
      if (travel <= 0) return;
      // Beats finish slightly early so the last frame rests on screen.
      const position = clamp(-rect.top / (travel * 0.92)) * 4;
      ['--a', '--b', '--c', '--d'].forEach((name, i) => el.style.setProperty(name, clamp(position - i).toFixed(3)));
      el.dataset.step = String(Math.min(3, Math.floor(position)));
      el.dataset.intro = String(position < INTRO_END);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(paint); };

    paint();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);

  return (
    <section ref={sectionRef} id="top" className="pxs" aria-labelledby="hero-h" data-step="0" data-intro="true">
      <div className="pxs-pin">
        <div className="pxs-bg" aria-hidden="true" />

        <div className="pxs-copy">
          <div className="pxs-intro">
            <span className="pxs-eyebrow"><i />Google review pages for local businesses</span>
            <h1 id="hero-h">Turn every visit into a <span className="pxs-grad">Google review.</span></h1>
            <p>One scan at your counter. No app, no searching.</p>
            <div className="pxs-actions">
              <Link href="/onboarding" className="pxb-btn pxb-btn-k pxs-cta">Create free preview<span className="pxb-chip"><ArrowUpRight /></span></Link>
              <span className="pxs-price">Free to try · Pay once, no monthly fee</span>
            </div>
            <ul className="pxs-trust" aria-label="Works with">
              <li><GoogleG size={15} />Google Maps</li>
              <li><CheckIcon size={14} />UPI and cards</li>
              <li><CheckIcon size={14} />No app for customers</li>
            </ul>
            <p className="pxs-tryqr">
              <span className="pxs-tryqr-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M11 18h2" /></svg></span>
              Try it now: point your phone camera at the stand.
            </p>
          </div>
          <ol id="journey" className="pxs-captions" aria-label="How a review gets to Google">
            {BEATS.map((beat, i) => (
              <li key={beat.word} data-beat={i}>
                <em>Step {i + 1} of 4</em>
                <strong>{beat.word}</strong>
                <span>{beat.line}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="pxs-scene">
          <div className="pxs-shadow" aria-hidden="true" />

          <CounterStand className="pxs-stand" />

          <div className="pxs-phone pxd" aria-hidden="true">
            <i className="pxd-btn pxd-l1" /><i className="pxd-btn pxd-l2" /><i className="pxd-btn pxd-r" />
            <div className="pxd-screen">
              <StatusBar />
              <i className="pxd-island" />

              <div className="pxs-screen pxs-cam" data-screen="0">
                <Image src="/categories/cafe-mobile.webp" alt="" fill sizes="220px" className="pxs-cam-feed" />
                <span className="pxs-cam-mode">QR</span>
                <div className="pxs-finder">
                  <i className="tl" /><i className="tr" /><i className="bl" /><i className="br" />
                  <div className="pxs-finder-code"><QRCodeSVG value={DEMO_URL} size={84} level="M" marginSize={0} /></div>
                  <i className="pxs-sweep" />
                </div>
                <span className="pxs-cam-pill"><GoogleG size={12} />funnel.pixoraautomations.com</span>
                <span className="pxs-shutter" />
              </div>

              <div className="pxs-screen pxs-page" data-screen="1">
                <div className="pxs-cover"><Image src="/categories/cafe-mobile.webp" alt="" fill sizes="220px" /></div>
                <div className="pxs-biz">
                  <span className="pxs-logo">TC</span>
                  <span><b>The Chai Corner</b><small>Café · Jaipur</small></span>
                </div>
                <div className="pxs-rate">
                  <GoogleG size={22} />
                  <p>How was your visit?</p>
                  <div className="pxs-stars">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <span key={i} style={cssVar('--i', i)}><StarIcon size={30} filled={false} /><StarIcon size={30} className="pxs-lit" /></span>
                    ))}
                    <i className="pxs-tap pxs-tap-star" />
                  </div>
                </div>
              </div>

              <div className="pxs-screen pxs-page pxs-write" data-screen="2">
                <small className="pxs-kicker">What did you like?</small>
                <div className="pxs-chips"><span className="on">Masala chai</span><span className="on">Service</span><span>Seating</span></div>
                <div className="pxs-ready">
                  <small>Your review is ready</small>
                  <div className="pxs-text">{REVIEW.map((word, i) => <span key={i} style={cssVar('--i', i)}>{word} </span>)}</div>
                </div>
                <div className="pxs-post"><span className="pxs-post-g"><GoogleG size={13} /></span>Post on Google<i className="pxs-tap" /></div>
              </div>

              <div className="pxs-screen pxs-gsheet" data-screen="3">
                <div className="pxs-gbar"><span>✕</span><b>The Chai Corner</b><span className="pxs-gpost">Post</span></div>
                <div className="pxs-gstars">{[0, 1, 2, 3, 4].map((i) => <StarIcon key={i} size={26} color="#FBBC04" />)}</div>
                <p>{REVIEW.join(' ')}</p>
                <small>Posting publicly across Google</small>
              </div>

              <i className="pxd-home" />
            </div>
            <i className="pxd-glare" />
          </div>

          <div className="pxs-review" aria-hidden="true">
            <span className="pxs-posted"><CheckIcon size={12} />Posted on Google</span>
            <div className="pxs-rv-head"><span className="pxs-avatar">A</span><span><b>Asha</b><small>Just now</small></span><GoogleG size={18} /></div>
            <div className="pxs-row">{[0, 1, 2, 3, 4].map((i) => <StarIcon key={i} size={15} color="#FBBC04" />)}</div>
            <p>{REVIEW.join(' ')}</p>
          </div>
        </div>

        <div className="pxs-foot" aria-hidden="true">
          <div className="pxs-dots">{BEATS.map((b, i) => <i key={b.word} data-beat={i} />)}</div>
          <small className="pxs-note">Example review</small>
        </div>
      </div>
    </section>
  );
}
