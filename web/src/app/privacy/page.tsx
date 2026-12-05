import type { Metadata } from 'next';
import LegalPage from '@/components/legal/LegalPage';
import { COMPANY } from '@/config/company';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How Pixora Funnel by Pixora Automations collects, uses and protects information.',
};

export default function PrivacyPolicyPage() {
  return (
    <LegalPage
      eyebrow="Data protection"
      title="Privacy Policy"
      intro={<>How <strong>{COMPANY.product}</strong>, operated by <strong>{COMPANY.legalName}</strong>, collects, uses and protects information on our platform and customer review pages.</>}
      sections={[
        {
          title: 'Information we collect',
          body: (
            <>
              <p><strong>Business owners:</strong></p>
              <ul>
                <li>Business name, type and city, and the WhatsApp number you give us.</li>
                <li>Your email address and sign-in details (Google sign-in or email and password).</li>
                <li>Your Google Maps link or Google place ID.</li>
                <li>Branding you upload, such as logos, cover images and menu items.</li>
                <li>If you order NFC cards or stands: the delivery name, email, phone number and address you enter.</li>
                <li>In the Pixora Funnel app: a push notification token for your phone, only if you allow notifications.</li>
              </ul>
              <p><strong>Customers who use a review page:</strong></p>
              <ul>
                <li>The star rating they choose (1 to 5).</li>
                <li>Private feedback text for 1 to 3 star ratings, and any contact details they choose to add.</li>
                <li>Basic visit data: time of visit, device type and browser, stored against a one-way hashed visitor code rather than an IP address.</li>
              </ul>
            </>
          ),
        },
        {
          title: 'How we use it',
          body: (
            <ul>
              <li><strong>Your review page:</strong> hosting your page and QR code at your own link.</li>
              <li><strong>Routing feedback:</strong> helping happy customers post on your Google profile and sending 1 to 3 star feedback to your private inbox.</li>
              <li><strong>Review suggestions:</strong> suggested reviews come from our own review library. If AI suggestions are switched on, the customer&apos;s stars, chosen topic and any words they type are sent to our AI provider to draft text they can edit.</li>
              <li><strong>Finding your Google listing:</strong> when you paste a Google Maps link, our server opens that link on Google to read the business name and place ID, and uses OpenStreetMap to look up the city from the map pin.</li>
              <li><strong>Alerts:</strong> telling you about new private feedback.</li>
              <li><strong>Dashboard numbers:</strong> scans, conversions and feedback for your business.</li>
              <li><strong>Your account:</strong> managing your free preview, lifetime plan and support requests.</li>
            </ul>
          ),
        },
        {
          title: 'Google and other services',
          body: (
            <>
              <p className="pxl-note">Customers post Google reviews themselves, from their own Google accounts. {COMPANY.product} never posts reviews on anyone&apos;s behalf, never creates fake reviews and never asks for Google passwords. Payments are processed by Cashfree; we do not store card or bank details.</p>
              <p>We use these service providers to run {COMPANY.product}: Supabase (database and sign-in), Netlify (website hosting), Cashfree (payments), and Expo with Google Firebase Cloud Messaging and Apple Push Notification service (app notifications). They process data only to provide their service to us.</p>
            </>
          ),
        },
        {
          title: 'The Pixora Funnel app',
          body: (
            <ul>
              <li><strong>Same account:</strong> the Android and iPhone app uses the same account and data as the website.</li>
              <li><strong>No access to your phone&apos;s data:</strong> the app does not use your location, contacts, camera, photos or files.</li>
              <li><strong>Notifications:</strong> if you allow them, we save a push token for your phone to send you updates about your account and offers from Pixora. You can turn them off at any time in your phone&apos;s settings.</li>
              <li><strong>No ads or trackers:</strong> the app shows no advertising and contains no third-party analytics.</li>
            </ul>
          ),
        },
        {
          title: 'Storage and security',
          body: (
            <ul>
              <li><strong>Encryption in transit:</strong> all traffic uses HTTPS.</li>
              <li><strong>Separation between businesses:</strong> database rules make sure owners can only see and change their own business.</li>
              <li><strong>Secure file storage:</strong> logos and menu images are stored with access controls.</li>
            </ul>
          ),
        },
        {
          title: 'Free preview and demos',
          body: <p>New businesses start with a free, unpublished preview with no time limit. Until the business pays once, customers who open the page see a &ldquo;not live yet&rdquo; notice. Sales demo pages expire after 24 hours. Your reviews and numbers stay safe in your dashboard.</p>,
        },
        {
          title: 'Cookies and local storage',
          body: <p>We do not use advertising trackers or sell personal data. We use essential cookies and browser storage to keep you signed in, remember your preferences, credit partner referrals and show a returning customer the right screen.</p>,
        },
        {
          title: 'Your rights',
          body: <p>You can ask to see, correct or delete your personal information, including deleting your whole account. Contact us and we will act on it.</p>,
        },
        {
          title: 'Deleting your account',
          body: (
            <>
              <p>Request deletion in the app (Account, then Request account deletion), on our <a href="/delete-account">account deletion page</a>, or by email or WhatsApp. Once we confirm the request comes from the account owner, we delete your account, businesses, review pages, customer feedback, menu items and push tokens within 30 days.</p>
              <p>We keep payment and invoice records for as long as Indian tax law requires, then delete them.</p>
            </>
          ),
        },
        {
          title: 'Contact and grievances',
          body: <p>For privacy questions or requests, contact {COMPANY.legalName} at <a href={COMPANY.phoneHref}>{COMPANY.phone}</a> (phone and WhatsApp) or <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>.</p>,
        },
      ]}
    />
  );
}
