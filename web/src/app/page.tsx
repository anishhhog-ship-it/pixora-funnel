/**
 * Home page — Server Component, rendered to static HTML and refreshed hourly
 * so prices and headline numbers follow what the admin has configured.
 */
import type { Metadata } from 'next';
import SeoSchema from '@/components/SeoSchema';
import HomeLanding from '@/components/home/HomeLanding';
import { getPublicPlans, getPublicStats } from '@/services/publicSiteService';

const BASE_URL = 'https://funnel.pixoraautomations.com';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'Pixora Funnel – QR and NFC Google Review Pages for Local Businesses',
  description:
    'Turn every visit into a Google review. Pixora Funnel gives restaurants, cafés, salons and clinics a branded QR and NFC review page. Free preview, one-time payment.',
  alternates: { canonical: BASE_URL },
  openGraph: {
    title: 'Pixora Funnel – Turn every visit into a Google review',
    description: 'Branded QR and NFC review pages for local businesses in India. Free preview, pay once to go live.',
    url: BASE_URL,
    images: [{ url: '/og-image.png?v=2', width: 1200, height: 630, alt: 'Pixora Funnel review page' }],
  },
};

export default async function HomePage() {
  const [plans, stats] = await Promise.all([getPublicPlans(), getPublicStats()]);
  const softwarePriceInr = plans.lifetime_software.priceInr;
  const nfcPriceInr = plans.lifetime_software_nfc.priceInr;

  return (
    <>
      <SeoSchema softwarePriceInr={softwarePriceInr} nfcPriceInr={nfcPriceInr} />
      <HomeLanding stats={stats} softwarePriceInr={softwarePriceInr} nfcPriceInr={nfcPriceInr} />
    </>
  );
}
