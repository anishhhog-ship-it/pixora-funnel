'use client';

import type { CSSProperties, ReactNode } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { GoogleG, StarIcon } from '@/components/brand/PixoraBrand';

/** A real, scannable code: visitors on a computer can try a live review page on their phone. */
export const DEMO_REVIEW_URL = 'https://funnel.pixoraautomations.com/f/pixora-automations';

export function StatusBar() {
  return (
    <div className="pxd-status">
      <span>9:41</span>
      <span className="pxd-icons" aria-hidden="true">
        <svg width="16" height="10" viewBox="0 0 16 10" fill="currentColor"><rect x="0" y="6" width="3" height="4" rx="1" /><rect x="4.3" y="4" width="3" height="6" rx="1" /><rect x="8.6" y="2" width="3" height="8" rx="1" /><rect x="12.9" y="0" width="3" height="10" rx="1" /></svg>
        <svg width="14" height="10" viewBox="0 0 14 10" fill="currentColor"><path d="M7 2.2c2 0 3.9.8 5.3 2.1l1-1A8.9 8.9 0 0 0 7 .8 8.9 8.9 0 0 0 .7 3.3l1 1A7.5 7.5 0 0 1 7 2.2Zm0 2.9c1.2 0 2.4.5 3.2 1.3l1-1A6 6 0 0 0 7 3.7a6 6 0 0 0-4.2 1.7l1 1C4.6 5.6 5.8 5.1 7 5.1Zm0 2.9c.5 0 .9.2 1.2.5L7 9.7 5.8 8.5c.3-.3.7-.5 1.2-.5Z" /></svg>
        <svg width="24" height="11" viewBox="0 0 24 11" fill="none"><rect x=".5" y=".5" width="20" height="10" rx="3" stroke="currentColor" opacity=".4" /><rect x="2" y="2" width="15" height="7" rx="1.6" fill="currentColor" /><path d="M22 4v3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity=".5" /></svg>
      </span>
    </div>
  );
}

/** Realistic phone frame. `lightStatus` turns the status bar white over photos. */
export function PhoneFrame({ children, width = 212, height = 436, lightStatus = false, className = '', style }: {
  children: ReactNode;
  width?: number;
  height?: number;
  lightStatus?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div className={`pxd${width < 180 ? ' pxd-sm' : ''} ${className}`} style={{ width, height, ...style }} aria-hidden="true">
      <i className="pxd-btn pxd-l1" /><i className="pxd-btn pxd-l2" /><i className="pxd-btn pxd-r" />
      <div className={`pxd-screen${lightStatus ? ' pxd-light' : ''}`}>
        <StatusBar />
        <i className="pxd-island" />
        {children}
        <i className="pxd-home" />
      </div>
      <i className="pxd-glare" />
    </div>
  );
}

/** Acrylic counter stand with a real QR code. */
export function CounterStand({ qrSize = 104, className = '', style }: { qrSize?: number; className?: string; style?: CSSProperties }) {
  return (
    <div className={`pxs-standbox ${className}`} style={style}>
      <div className="pxs-acrylic">
        <div className="pxs-card">
          <div className="pxs-card-biz"><span className="pxs-logo" aria-hidden="true">TC</span>The Chai Corner</div>
          <b>Loved your visit?</b>
          <small>Scan to review us on Google</small>
          <div className="pxs-qr"><QRCodeSVG value={DEMO_REVIEW_URL} size={qrSize} level="M" marginSize={0} title="Scan to try a live Pixora review page" /></div>
          <div className="pxs-card-g" aria-hidden="true"><GoogleG size={13} />{[0, 1, 2, 3, 4].map((i) => <StarIcon key={i} size={11} />)}</div>
        </div>
      </div>
      <div className="pxs-base" aria-hidden="true" />
    </div>
  );
}
