import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage from '@/components/legal/LegalPage';
import { COMPANY } from '@/config/company';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'Terms of Service for Pixora Funnel by Pixora Automations.',
};

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export default function TermsOfServicePage() {
  return (
    <LegalPage
      eyebrow="Service agreement"
      title="Terms of Service"
      intro={<>Please read these terms before using <strong>{COMPANY.product}</strong> or any hardware provided by <strong>{COMPANY.legalName}</strong>, a business owned and operated by <strong>{COMPANY.legalOwner}</strong> (&ldquo;we&rdquo;, &ldquo;us&rdquo;).</>}
      sections={[
        {
          title: 'Acceptance of terms',
          body: <p>By signing up, creating a review page, scanning a Pixora QR code or using our software or NFC hardware, you agree to these Terms and our <Link href="/privacy">Privacy Policy</Link>. If you do not agree, please stop using the service.</p>,
        },
        {
          title: 'What the service is',
          body: (
            <>
              <p>{COMPANY.product} gives local businesses customer feedback, review and digital menu tools. It includes:</p>
              <ul>
                <li>Hosted QR and NFC review pages for each business at its own link.</li>
                <li>Rating-based routing: 4 to 5 star experiences are guided to Google, and 1 to 3 star feedback goes to the owner&apos;s private inbox.</li>
                <li>Digital menus and catalogues for restaurants, salons, clinics and stores.</li>
                <li>A dashboard with scans, feedback and review tools.</li>
              </ul>
            </>
          ),
        },
        {
          title: 'Free preview',
          body: (
            <ul>
              <li>Every new business starts with a <strong>free, unpublished preview</strong>, with no time limit and no card required.</li>
              <li>During the preview you can build your page, menus and QR codes and check every screen while signed in.</li>
              <li>Until you pay once, customers who open the page see &ldquo;This review page isn&rsquo;t live yet.&rdquo;</li>
              <li>Paying for a lifetime plan publishes the page immediately. Your link and QR code stay the same.</li>
              <li>Demo pages made by our sales team expire after 24 hours. Contact us at {COMPANY.phone} or buy a plan to restore access.</li>
            </ul>
          ),
        },
        {
          title: 'Lifetime pricing',
          body: <p>{COMPANY.product} is sold as a one-time purchase with lifetime access, with no monthly fee: Lifetime Software at <strong>{inr(COMPANY.prices.software)}</strong>, or Lifetime Software with NFC doorstep delivery at <strong>{inr(COMPANY.prices.softwareWithNfc)}</strong>. See our <Link href="/refund-policy">Refund &amp; Cancellation Policy</Link>.</p>,
        },
        {
          title: 'Physical hardware',
          body: <p>Optional items such as NFC tap cards and acrylic stands are customised with your business QR code and delivered to your address. See our <Link href="/shipping-policy">Shipping &amp; Delivery Policy</Link>. Once printed, hardware is non-refundable unless it arrives damaged.</p>,
        },
        {
          title: 'Your responsibilities',
          body: (
            <>
              <p>As an account holder you agree not to:</p>
              <ul>
                <li>Upload unlawful, fraudulent, defamatory or infringing content, including logos or trademarks you do not own.</li>
                <li>Link a Google listing that is not your business, or send reviews to an unrelated business.</li>
                <li>Use bots or scripts to create fake scans, feedback or reviews.</li>
                <li>Reverse-engineer, decompile or attack the security of the platform.</li>
              </ul>
            </>
          ),
        },
        {
          title: 'Google and other platforms',
          body: <p>{COMPANY.product} helps customers write and reach your Google review page. We do not own Google Maps, cannot guarantee search rankings, and cannot stop Google from removing reviews that break its policies. You are responsible for keeping your Google Business Profile in line with Google&apos;s guidelines.</p>,
        },
        {
          title: 'Limitation of liability',
          body: <p>To the fullest extent the law allows, {COMPANY.legalName} is not liable for indirect, incidental, special or consequential damages from using or being unable to use the service, temporary downtime, or customer interactions at your business.</p>,
        },
        {
          title: 'Governing law',
          body: <p>These Terms are governed by the laws of India. Disputes are subject to the exclusive jurisdiction of the courts in Jaipur, Rajasthan, India.</p>,
        },
        {
          title: 'Contact',
          body: <p>For plans, activation or support, call or WhatsApp <a href={COMPANY.phoneHref}>{COMPANY.phone}</a> or email <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>.</p>,
        },
      ]}
    />
  );
}
