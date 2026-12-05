import type { Metadata } from 'next';
import LegalPage from '@/components/legal/LegalPage';
import { COMPANY } from '@/config/company';

export const metadata: Metadata = {
  title: 'Refund & Cancellation Policy',
  description: 'Refund and cancellation policy for Pixora Funnel lifetime plans and NFC hardware.',
};

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export default function RefundPolicyPage() {
  return (
    <LegalPage
      eyebrow="Payments"
      title="Refund & Cancellation Policy"
      intro={<>{COMPANY.product} lets you build and check your full review page for free before you pay, so you know exactly what you are buying.</>}
      sections={[
        {
          title: 'What you pay for',
          body: (
            <ul>
              <li><strong>Lifetime Software ({inr(COMPANY.prices.software)}):</strong> a one-time payment that publishes your review page for life. It is a digital product, activated as soon as the payment is confirmed.</li>
              <li><strong>Lifetime Software + NFC ({inr(COMPANY.prices.softwareWithNfc)}):</strong> the same software plus NFC tap hardware printed with your QR code and delivered to you.</li>
              <li>There is no subscription, so there is nothing to renew or cancel later.</li>
            </ul>
          ),
        },
        {
          title: 'Refunds for the software',
          body: (
            <>
              <p>Because you can check every screen in the free preview first, software payments are generally non-refundable once your page is live. We will give a <strong>full refund</strong> if:</p>
              <ul>
                <li>you were charged twice for the same order;</li>
                <li>you paid but your page was not activated and we could not fix it within 48 hours; or</li>
                <li>a fault on our side stops the core review page from working and we cannot fix it within 7 days of you reporting it.</li>
              </ul>
            </>
          ),
        },
        {
          title: 'Refunds for NFC hardware',
          body: <p>NFC cards and stands are printed for your business, so they cannot be returned once printed. If an item arrives damaged or does not work, tell us within <strong>48 hours</strong> of delivery with a photo and we will replace it free of charge.</p>,
        },
        {
          title: 'Cancelling an order',
          body: <p>You can cancel a hardware order before it is printed for a full refund of the hardware part. Software orders cannot be cancelled after activation, except in the cases listed above.</p>,
        },
        {
          title: 'How to ask for a refund',
          body: <p>Write to <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a> or WhatsApp <a href={COMPANY.whatsapp} target="_blank" rel="noopener noreferrer">{COMPANY.phone}</a> within <strong>7 days</strong> of payment with your order ID. Approved refunds go back to the original payment method within 5 to 7 working days, depending on your bank.</p>,
        },
      ]}
    />
  );
}
