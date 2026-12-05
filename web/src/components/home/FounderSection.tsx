'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { COMPANY } from '@/config/company';
import { ArrowUpRight } from '@/components/brand/PixoraBrand';
import { FOUNDER_VISION, FounderAvatar, LinkedInButton } from '@/components/home/founderContent';

/** Home page "From the founder" block: tap a value to read it; it also cycles on its own. */
export default function FounderSection() {
  const [active, setActive] = useState(0);
  const touched = useRef(false);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      if (!touched.current) setActive((i) => (i + 1) % FOUNDER_VISION.length);
    }, 6000);
    return () => window.clearInterval(id);
  }, []);

  const choose = (i: number) => { touched.current = true; setActive(i); };
  const current = FOUNDER_VISION[active];

  return (
    <section id="founder" className="pxb-wrap pxf" aria-labelledby="pxf-h">
      <div className="pxf-card">
        <div className="pxf-who">
          <FounderAvatar size={88} />
          <div>
            <span className="pxb-eb">From the founder</span>
            <h2 id="pxf-h" className="pxf-name">{COMPANY.founder.name}</h2>
            <p className="pxf-role">{COMPANY.founder.role}</p>
          </div>
        </div>

        <blockquote className="pxf-quote">
          &ldquo;Every local business deserves the tools big brands use, at a price it pays once.&rdquo;
        </blockquote>

        <div className="pxf-tabs" role="tablist" aria-label="Our vision">
          {FOUNDER_VISION.map((v, i) => (
            <button
              key={v.key}
              type="button"
              role="tab"
              id={`pxf-tab-${v.key}`}
              aria-selected={i === active}
              aria-controls="pxf-panel"
              className="pxf-tab"
              data-on={i === active ? '1' : undefined}
              onClick={() => choose(i)}
            >
              {v.title}
            </button>
          ))}
        </div>
        <div id="pxf-panel" role="tabpanel" aria-labelledby={`pxf-tab-${current.key}`} className="pxf-panel" key={current.key}>
          <p>{current.text}</p>
        </div>

        <div className="pxf-acts">
          <Link href="/about" className="pxb-btn pxb-btn-k" style={{ justifyContent: 'space-between' }}>
            Read our story<span className="pxb-chip"><ArrowUpRight /></span>
          </Link>
          <LinkedInButton />
        </div>
      </div>
    </section>
  );
}
