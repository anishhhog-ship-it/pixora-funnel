import type { SVGProps } from 'react';

/**
 * Pixora Funnel app mark: the owner's logo (master files in docs/brand).
 * A small PNG is used up to 48px, the 512px one above that.
 */
export function PixoraMark({ size = 36, className }: { size?: number; sparkle?: boolean; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny static brand mark; image optimisation adds nothing here
    <img
      src={size <= 48 ? '/pixora-mark-96.png?v=2' : '/pixora-mark.png?v=2'}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      decoding="async"
      className={className}
      style={{ display: 'block', flexShrink: 0, width: size, height: size }}
    />
  );
}

/** Mark plus "Pixora Funnel" wordmark. */
export function PixoraLogo({ size = 36, tone = 'dark' }: { size?: number; tone?: 'dark' | 'light' }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: tone === 'light' ? '#fff' : '#000' }}>
      <PixoraMark size={size} />
      <span style={{ fontSize: Math.round(size * 0.56), letterSpacing: '-0.03em', lineHeight: 1, whiteSpace: 'nowrap' }}>
        <b style={{ fontWeight: 700 }}>Pixora</b> Funnel
      </span>
    </span>
  );
}

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

export function ArrowUpRight({ size = 16, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true" {...rest}>
      <path d="M7 17L17 7M9 7h8v8" />
    </svg>
  );
}

export function CheckIcon({ size = 16, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <path d="M5 12l5 5 9-10" />
    </svg>
  );
}

const STAR_PATH = 'M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z';

export function StarIcon({ size = 24, filled = true, color = '#F4B400', ...rest }: IconProps & { filled?: boolean; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...rest}
      fill={filled ? color : 'none'} stroke={filled ? 'none' : '#C9D3C6'} strokeWidth={filled ? 0 : 1.6} strokeLinejoin="round">
      <path d={STAR_PATH} />
    </svg>
  );
}

export function GoogleG({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.2C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.6 5.9c4.4-4.1 6.7-10.1 6.7-17.3z" />
      <path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.3.8-4.7l-7.9-6.2C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.9l7.9-6.2z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.2C6.6 42.6 14.6 48 24 48z" />
    </svg>
  );
}

/** Decorative QR-like glyph (not a scannable code). */
export function QrGlyph({ size = 120, centerMark = false }: { size?: number; centerMark?: boolean }) {
  return (
    <svg viewBox="0 0 29 29" width={size} height={size} aria-hidden="true" shapeRendering="crispEdges">
      <g fill="#000"><path d="M0 0h7v7H0zM22 0h7v7h-7zM0 22h7v7H0zM9 0h2v2H9zM13 1h3v2h-3zM18 0h2v3h-2zM9 4h3v2H9zM14 5h2v3h-2zM17 5h3v2h-3zM0 9h3v2H0zM5 9h4v2H5zM11 9h2v4h-2zM15 10h4v2h-4zM21 9h3v2h-3zM26 10h3v2h-3zM2 13h3v2H2zM7 13h3v3H7zM13 14h3v2h-3zM18 13h2v3h-2zM22 13h4v2h-4zM0 17h2v3H0zM4 18h4v2H4zM10 17h3v2h-3zM15 18h2v3h-2zM20 17h3v2h-3zM25 16h2v4h-2zM9 21h2v3H9zM13 22h4v2h-4zM19 21h2v2h-2zM22 22h3v3h-3zM26 22h3v2h-3zM10 26h3v3h-3zM15 25h2v2h-2zM18 26h4v2h-4zM24 26h2v3h-2zM27 25h2v2h-2z" /></g>
      <g fill="#fff"><path d="M1 1h5v5H1zM23 1h5v5h-5zM1 23h5v5H1z" /></g>
      <g fill="#000"><path d="M2 2h3v3H2zM24 2h3v3h-3zM2 24h3v3H2z" /></g>
      {centerMark ? (
        <>
          <rect x="11.5" y="11.5" width="6" height="6" rx="1.4" fill="#00AD5C" />
          <path d="M13.6 16v-3h1.6a1 1 0 0 1 0 2h-.8v1z" fill="#fff" />
        </>
      ) : null}
    </svg>
  );
}

export function NfcWaves({ size = 26, color = '#CEF993' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" aria-hidden="true">
      <path d="M8.5 8.5a5 5 0 0 1 0 7M12 6a8.5 8.5 0 0 1 0 12M15.5 3.5a12 12 0 0 1 0 17" />
    </svg>
  );
}

export function WhatsAppIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20l1.3-3.8A8 8 0 1 1 8 19z" />
    </svg>
  );
}
