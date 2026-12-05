import type { Metadata } from 'next';
import LegalPage from '@/components/legal/LegalPage';
import { COMPANY } from '@/config/company';

export const metadata: Metadata = {
  title: 'Delete your account',
  description: 'How to delete your Pixora Funnel account and data, what we delete and what we keep.',
  alternates: { canonical: 'https://funnel.pixoraautomations.com/delete-account' },
};

const MAILTO = `mailto:${COMPANY.email}?subject=${encodeURIComponent('Delete my Pixora Funnel account')}&body=${encodeURIComponent('Please delete my Pixora Funnel account and its data.\n\nAccount email or WhatsApp number: ')}`;
const WHATSAPP = `https://wa.me/919257378047?text=${encodeURIComponent('Hi Pixora, please delete my Pixora Funnel account. My account email or WhatsApp number is: ')}`;

/** Public account deletion page (linked from the app, the privacy policy and Google Play). */
export default function DeleteAccountPage() {
  return (
    <LegalPage
      eyebrow="Your data"
      title="Delete your account"
      intro={<>How to delete your <strong>{COMPANY.product}</strong> account (app and website, by <strong>{COMPANY.legalName}</strong>) and the data that goes with it.</>}
      showContact={false}
      sections={[
        {
          title: 'How to ask',
          body: (
            <>
              <p>Use whichever is easiest. You don&apos;t need the app installed.</p>
              <ul>
                <li><strong>In the app:</strong> open Account, then tap Request account deletion.</li>
                <li><strong>By email:</strong> <a href={MAILTO}>email {COMPANY.email}</a> from the email address you log in with.</li>
                <li><strong>On WhatsApp:</strong> <a href={WHATSAPP}>message {COMPANY.phone}</a> from the number you gave us.</li>
              </ul>
              <p>Tell us your account email or WhatsApp number. If the request doesn&apos;t come from that email or number, we&apos;ll check that it&apos;s you before deleting anything.</p>
            </>
          ),
        },
        {
          title: 'What we delete',
          body: (
            <ul>
              <li>Your account and login (email, password or Google sign-in link, WhatsApp number).</li>
              <li>Your businesses, review pages and QR links. The links stop working.</li>
              <li>Customer feedback, ratings and visit numbers for your businesses.</li>
              <li>Menu and catalogue items, logos and images you uploaded.</li>
              <li>Push notification tokens for your phones, and delivery details from NFC card or stand orders.</li>
            </ul>
          ),
        },
        {
          title: 'What we keep, and for how long',
          body: <p>We keep payment and invoice records for as long as Indian tax law requires, then delete them. Reviews that customers posted on Google stay on Google, because they belong to the customers who wrote them.</p>,
        },
        {
          title: 'How long it takes',
          body: <p>We delete your data within 30 days of confirming your request, and message you when it&apos;s done. Want to delete only part of your data, such as one business or some feedback? Ask us the same way.</p>,
        },
      ]}
    />
  );
}
