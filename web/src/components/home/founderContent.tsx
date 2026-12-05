import Image from 'next/image';
import { COMPANY } from '@/config/company';

/** Founder content shared by the home page section and /about (server-safe). */

export const FOUNDER_VISION = [
  {
    key: 'simple',
    title: 'Simple for every shop',
    text: 'If a tool needs training, it is too hard. Every screen is made for a phone and for owners who are busy serving customers.',
  },
  {
    key: 'once',
    title: 'Pay once, own it',
    text: 'No subscriptions and no surprise bills. One fair price for life, because small businesses deserve costs they can plan for.',
  },
  {
    key: 'honest',
    title: 'Honest growth',
    text: 'Real customers post real reviews from their own Google accounts. We make it easy, and we never post on anyone’s behalf.',
  },
  {
    key: 'india',
    title: 'Built for Bharat',
    text: 'UPI payments, WhatsApp support and pages that load fast on any phone, so every local business can grow online.',
  },
];

const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

export function FounderAvatar({ size = 120 }: { size?: number }) {
  const { name, photo } = COMPANY.founder;
  return (
    <span className="pxf-avatar" style={{ width: size, height: size }}>
      {photo
        ? <Image src={photo} alt={name} fill sizes={`${size}px`} style={{ objectFit: 'cover' }} />
        : <span style={{ fontSize: size * 0.34 }}>{initials(name)}</span>}
    </span>
  );
}

export function LinkedInButton() {
  const url = COMPANY.founder.linkedin;
  if (!url) return null;
  return (
    <a className="pxf-in" href={url} target="_blank" rel="noopener noreferrer">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.07 2.07 0 1 1 0-4.14 2.07 2.07 0 0 1 0 4.14zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" /></svg>
      Connect on LinkedIn
    </a>
  );
}
