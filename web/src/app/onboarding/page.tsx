import { Suspense } from 'react';
import type { Metadata } from 'next';
import Onboarding from './Onboarding';

export const metadata: Metadata = {
  title: 'Create your free preview',
  description: 'Set up your Google review page and QR code in about a minute. Free to build and check, pay once to go live.',
};

export default function OnboardingPage() {
  return (
    <Suspense fallback={<div className="pxb pxo"><div className="pxo-load"><i className="pxo-spin" aria-hidden="true" /></div></div>}>
      <Onboarding />
    </Suspense>
  );
}
