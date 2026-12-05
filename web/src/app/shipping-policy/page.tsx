import type { Metadata } from 'next';
import LegalPage from '@/components/legal/LegalPage';
import { COMPANY } from '@/config/company';

export const metadata: Metadata = {
  title: 'Shipping & Delivery Policy',
  description: 'How Pixora Funnel software and NFC hardware are delivered.',
};

export default function ShippingPolicyPage() {
  return (
    <LegalPage
      eyebrow="Delivery"
      title="Shipping & Delivery Policy"
      intro={<>How and when you receive what you buy from {COMPANY.legalName}.</>}
      sections={[
        {
          title: 'Software: delivered instantly online',
          body: <p>{COMPANY.product} is online software. There is nothing to ship. Your review page goes live as soon as your payment is confirmed, usually within a minute, and you manage it from your dashboard. Your link and QR code are available to download right away.</p>,
        },
        {
          title: 'NFC hardware: shipped to your door',
          body: (
            <ul>
              <li>NFC cards and stands are printed with your business QR code after payment.</li>
              <li>Cards and stands are programmed and dispatched by express courier within <strong>24 to 48 business hours</strong>. Delivery usually takes <strong>3 to 5 business days</strong> across India, depending on your location.</li>
              <li>Shipping is included in the plan price. We share tracking details on WhatsApp or email once your order is dispatched.</li>
            </ul>
          ),
        },
        {
          title: 'Delivery address',
          body: <p>Please make sure your delivery address and phone number are correct. If a parcel is returned because of a wrong address or nobody being available, we can resend it once the details are confirmed.</p>,
        },
        {
          title: 'Damaged or missing items',
          body: <p>If your parcel arrives damaged or items are missing, tell us within <strong>48 hours</strong> of delivery with a photo and we will replace them. See our <a href="/refund-policy">Refund &amp; Cancellation Policy</a>.</p>,
        },
      ]}
    />
  );
}
