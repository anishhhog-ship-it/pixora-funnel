/**
 * JSON-LD structured data for the home page. Everything here must match what
 * the page actually shows: the FAQ comes from the same list the page renders
 * and prices come from the admin-configured plans.
 */
import { HOME_FAQ } from '@/components/home/homeContent';

const BASE_URL = 'https://funnel.pixoraautomations.com';

interface SeoSchemaProps {
  softwarePriceInr: number;
  nfcPriceInr: number;
}

export default function SeoSchema({ softwarePriceInr, nfcPriceInr }: SeoSchemaProps) {
  const seller = { '@type': 'Organization', name: 'Pixora Automations' };

  const softwareApplication = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Pixora Funnel',
    url: BASE_URL,
    description:
      'Pixora Funnel gives local businesses a branded QR and NFC review page that takes customers straight to their Google review box, with private feedback, a digital menu and scan analytics.',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    countriesSupported: 'IN',
    inLanguage: 'en-IN',
    featureList: [
      'QR review page',
      'NFC tap-to-review card',
      'Review topic prompts',
      'Private feedback inbox',
      'Digital menu or price list',
      'Scan analytics',
    ],
    offers: [
      {
        '@type': 'Offer',
        name: 'Lifetime software',
        price: String(softwarePriceInr),
        priceCurrency: 'INR',
        description: 'One-time payment for lifetime access to the QR review page, Google review link setup, digital menu and dashboard.',
        availability: 'https://schema.org/InStock',
        seller,
      },
      {
        '@type': 'Offer',
        name: 'Lifetime software + NFC card',
        price: String(nfcPriceInr),
        priceCurrency: 'INR',
        description: 'Everything in lifetime software plus a branded NFC tap-to-review card delivered in India.',
        availability: 'https://schema.org/InStock',
        seller,
      },
    ],
  };

  const organization = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Pixora Automations',
    alternateName: 'Pixora Funnel',
    url: 'https://pixoraautomations.com',
    logo: `${BASE_URL}/pixora-logo.png?v=2`,
    areaServed: { '@type': 'Country', name: 'India' },
    contactPoint: [
      {
        '@type': 'ContactPoint',
        telephone: '+91-92573-78047',
        contactType: 'customer support',
        availableLanguage: ['English', 'Hindi'],
      },
    ],
    sameAs: ['https://pixoraautomations.com', 'https://wa.me/919257378047'],
  };

  const faq = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: HOME_FAQ.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  };

  const webSite = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Pixora Funnel',
    url: BASE_URL,
    inLanguage: 'en-IN',
    publisher: seller,
  };

  return (
    <>
      {[softwareApplication, organization, faq, webSite].map((schema, index) => (
        <script
          key={index}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }}
        />
      ))}
    </>
  );
}
