'use client';

import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { QRCodeSVG } from 'qrcode.react';

type Platform = 'android' | 'ios';

const noSubscribe = () => () => {};

/** The visitor's phone type, or null on a computer (and during server render). */
function detectPhone(): Platform | null {
  const ua = navigator.userAgent;
  const iPadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  if (/iPhone|iPad|iPod/i.test(ua) || iPadOs) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return null;
}

const LABEL: Record<Platform, string> = { android: 'Android', ios: 'iPhone' };

/**
 * Shows the card for the visitor's phone first. On phones only the chosen card
 * is visible (with a switch); on computers both cards sit side by side.
 */
export default function PlatformPicker({ android, ios }: { android: ReactNode; ios: ReactNode }) {
  const phone = useSyncExternalStore(noSubscribe, detectPhone, () => null);
  const [picked, setPicked] = useState<Platform | null>(null);
  const shown: Platform = picked ?? phone ?? 'android';

  return (
    <div className="pxdl-pick">
      <div className="pxdl-seg" role="group" aria-label="Choose your phone">
        {(['android', 'ios'] as const).map((p) => (
          <button key={p} type="button" aria-pressed={shown === p} onClick={() => setPicked(p)}>
            {LABEL[p]}
            {phone === p && <i>Your phone</i>}
          </button>
        ))}
      </div>
      <div className="pxdl-cards">
        <div className="pxdl-slot" data-on={shown === 'android' ? '1' : undefined}>{android}</div>
        <div className="pxdl-slot" data-on={shown === 'ios' ? '1' : undefined}>{ios}</div>
      </div>
    </div>
  );
}

/** Lets visitors on a computer open the download page on their phone. */
export function DownloadQr({ url }: { url: string }) {
  return (
    <div className="pxdl-qr">
      <QRCodeSVG value={url} size={104} level="M" marginSize={0} title="Scan to open the download page on your phone" />
      <p><b>On a computer?</b> Scan this with your phone&rsquo;s camera to open this page there.</p>
    </div>
  );
}
