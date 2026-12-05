import type { Metadata } from 'next';
import Link from 'next/link';
import HomeHeader from '@/components/home/HomeHeader';
import SiteFooter from '@/components/home/SiteFooter';
import { PhoneFrame } from '@/components/home/Device';
import { ArrowUpRight, CheckIcon, PixoraMark, StarIcon } from '@/components/brand/PixoraBrand';
import { MOBILE_DOWNLOAD_CONFIG } from '@/config/mobileDownload';
import PlatformPicker, { DownloadQr } from './PlatformPicker';

const BASE_URL = 'https://funnel.pixoraautomations.com';
const { version, android, ios } = MOBILE_DOWNLOAD_CONFIG;

export const metadata: Metadata = {
  title: 'Download the Pixora Funnel app for Android and iPhone',
  description: 'Get the free Pixora Funnel app: check your review page, share your QR code and order NFC cards from your phone. Android download and iPhone home-screen app.',
  alternates: { canonical: `${BASE_URL}/download` },
};

// Only what the app really does (also used for the Play Store listing).
const FEATURES = [
  { t: 'Your page at a glance', b: 'See whether your review page is live and what happened on it recently.' },
  { t: 'Your QR, always with you', b: 'Show, copy or share your QR code and review link anywhere.' },
  { t: 'Change how your page looks', b: 'Update your business name, logo, colour and tagline in seconds.' },
  { t: 'NFC cards and stands', b: 'Order tap-to-review NFC cards and counter stands, delivered to you.' },
];

function DownloadIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11" /><path d="m7 10 5 5 5-5" /><path d="M5 20h14" /></svg>;
}

function AddIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8.5v7M8.5 12h7" /></svg>;
}

/** The iOS share glyph, drawn inline so owners recognise the button. */
function ShareGlyph() {
  return <svg className="pxdl-glyph" width="15" height="17" viewBox="0 0 15 17" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-label="Share button" role="img"><path d="M7.5 1v10M4 4.3 7.5 1 11 4.3" /><path d="M5 7H2.5a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1H10" /></svg>;
}

function PlayBadge({ href }: { href: string }) {
  return (
    <a className="pxdl-play" href={href} target="_blank" rel="noopener noreferrer">
      <svg width="22" height="24" viewBox="0 0 22 24" aria-hidden="true"><path fill="#34A853" d="M1 1.2 12.5 12 1 22.8c-.4-.3-.6-.8-.6-1.4V2.6c0-.6.2-1.1.6-1.4z" /><path fill="#FBBC05" d="m16.3 8.4-3.8 3.6 3.8 3.6 4.3-2.4c1.2-.7 1.2-1.8 0-2.5z" /><path fill="#EA4335" d="M12.5 12 1 22.8c.4.4 1.1.4 1.9 0l13.4-7.2z" /><path fill="#4285F4" d="M12.5 12 16.3 8.4 2.9 1.2C2.1.8 1.4.8 1 1.2z" /></svg>
      <span><small>Get it on</small>Google Play</span>
    </a>
  );
}

function AndroidCard() {
  return (
    <article className="pxdl-card" aria-labelledby="dl-android">
      <div className="pxdl-card-h">
        <PixoraMark size={48} />
        <div>
          <h2 id="dl-android">Pixora Funnel for Android</h2>
          <p>Version {version} · {android.sizeLabel} · Android {android.minAndroid} or newer</p>
        </div>
      </div>

      <a className="pxdl-main" href={android.downloadHref} download>
        <span className="pxdl-main-i"><DownloadIcon /></span>
        <span><b>Download for Android</b><small>Free · APK file · {android.sizeLabel}</small></span>
      </a>
      {android.playStoreUrl && <div className="pxdl-alt"><PlayBadge href={android.playStoreUrl} /></div>}

      <h3>How to install</h3>
      <ol className="pxdl-steps">
        <li><span>Tap <b>Download for Android</b> and wait for it to finish.</span></li>
        <li><span><b>Open the file</b> from the notification bar or your Downloads.</span></li>
        <li><span>If your phone asks, <b>allow your browser to install apps</b>, then go back.</span></li>
        <li><span>Tap <b>Install</b>, then <b>Open</b>, and log in.</span></li>
      </ol>
      <p className="pxdl-note">
        If Google Play Protect asks, tap <b>More details</b>, then <b>Install anyway</b>. Android can ask this for apps downloaded from a website instead of the Play Store. Download doesn&rsquo;t start? Open this page in Chrome.
      </p>
    </article>
  );
}

function IphoneCard() {
  if (ios.url) {
    return (
      <article className="pxdl-card" aria-labelledby="dl-ios">
        <div className="pxdl-card-h">
          <PixoraMark size={48} />
          <div>
            <h2 id="dl-ios">Pixora Funnel for iPhone</h2>
            <p>Free · iPhone and iPad</p>
          </div>
        </div>
        <a className="pxdl-main" href={ios.url} target="_blank" rel="noopener noreferrer">
          <span className="pxdl-main-i"><DownloadIcon /></span>
          <span><b>Download on the App Store</b><small>Free</small></span>
        </a>
      </article>
    );
  }

  return (
    <article className="pxdl-card" aria-labelledby="dl-ios">
      <div className="pxdl-card-h">
        <PixoraMark size={48} />
        <div>
          <h2 id="dl-ios">Pixora Funnel for iPhone</h2>
          <p>Free · Goes on your home screen · No App Store download</p>
        </div>
      </div>

      <a className="pxdl-main" href={ios.webAppStart} target="_blank" rel="noopener">
        <span className="pxdl-main-i"><AddIcon /></span>
        <span><b>Open Pixora Funnel</b><small>Then add it to your home screen</small></span>
      </a>

      <h3>How to add it</h3>
      <ol className="pxdl-steps">
        <li><span>In <b>Safari</b>, tap <b>Open Pixora Funnel</b> above.</span></li>
        <li><span>Tap the <b>Share</b> button <ShareGlyph /> at the bottom. On newer iPhones, tap <b>⋯</b> first, then Share.</span></li>
        <li><span>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</span></li>
        <li><span>Open <b>Pixora Funnel</b> from your home screen and log in once.</span></li>
      </ol>
      <p className="pxdl-note">
        Opened this from WhatsApp or Instagram? Open it in Safari first: tap <b>⋯</b> or the compass button and choose <b>Open in Safari</b>. Made your free preview with only your WhatsApp number? Tap <b>Save your login</b> in your dashboard first, so you can log in from the home screen.
      </p>
    </article>
  );
}

const FAQ = [
  {
    q: 'Is the app free?',
    a: 'Yes. It’s free for every Pixora Funnel customer and uses the same login as the website.',
  },
  {
    q: 'Is the Android download safe?',
    a: 'Yes. It’s our official app. Download it only from this page on funnel.pixoraautomations.com. The warning Android may show is normal for apps that don’t come from the Play Store.',
  },
  ios.url
    ? { q: 'Does it work on iPad?', a: 'Yes. Download it from the App Store on your iPhone or iPad.' }
    : {
      q: 'Is there an iPhone app?',
      a: 'Yes. On iPhone, Pixora Funnel runs from your home screen like any other app: full screen, with its own icon and your login saved. There’s nothing to download from the App Store, and you always have the latest version.',
    },
  {
    q: 'How do I update the app?',
    a: ios.url
      ? 'Android: download it again from this page and tap Install. Your login stays. iPhone: the App Store updates it for you.'
      : 'Android: download it again from this page and tap Install. Your login stays. iPhone: it updates on its own.',
  },
];

export default function DownloadPage() {
  return (
    <div className="pxb" style={{ background: '#fff', minHeight: '100vh' }}>
      <HomeHeader />
      <main className="pxb-wrap pxdl">
        <section className="pxdl-hero">
          <div className="pxdl-copy">
            <span className="pxb-eb">Pixora Funnel app</span>
            <h1>Your review page, in your pocket.</h1>
            <p>Check your review page, share your QR code and order NFC cards from your phone. Free for every Pixora Funnel customer, with the same login as the website.</p>
            <div className="pxdl-chips">
              <span>Android {android.minAndroid}+</span>
              <span>iPhone</span>
              <span>Free</span>
            </div>
            <DownloadQr url={`${BASE_URL}${MOBILE_DOWNLOAD_CONFIG.downloadPage}`} />
          </div>

          <div className="pxdl-visual" aria-hidden="true">
            <PhoneFrame width={250} height={515} lightStatus={false}>
              <div className="pxdl-app">
                <div className="pxdl-app-top"><span className="pxdl-ava">TC</span><span><b>The Chai Corner</b><i>Live</i></span></div>
                <div className="pxdl-app-card dark">
                  <small>This week</small>
                  <b>18 new Google reviews</b>
                  <span>{[0, 1, 2, 3, 4].map((i) => <StarIcon key={i} size={13} />)} 4.8 average</span>
                </div>
                <div className="pxdl-app-grid">
                  <div><b>142</b><small>QR scans</small></div>
                  <div><b>3</b><small>Feedback</small></div>
                </div>
                <div className="pxdl-app-note"><i />New private feedback · 2 min ago</div>
                <div className="pxdl-app-tabs"><i data-on="1" /><i /><i /><i /><i /></div>
              </div>
            </PhoneFrame>
          </div>
        </section>

        <section className="pxdl-get" id="get" aria-label="Download the app">
          <PlatformPicker android={<AndroidCard />} ios={<IphoneCard />} />
          <p className="pxdl-small">New to Pixora? <Link href="/onboarding">Create your free preview</Link> first. Already a customer? <Link href="/login">Log in on the web</Link>.</p>
        </section>

        <section className="pxdl-feats" aria-label="What you can do in the app">
          {FEATURES.map((f) => (
            <div key={f.t}><span><CheckIcon size={16} /></span><b>{f.t}</b><p>{f.b}</p></div>
          ))}
        </section>

        <section className="pxdl-faq" aria-labelledby="dl-faq">
          <h2 id="dl-faq">Questions</h2>
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </section>

        <div style={{ display: 'flex', justifyContent: 'center', margin: '40px 0 8px' }}>
          <Link href="/onboarding" className="pxb-btn pxb-btn-k">Create your free preview<span className="pxb-chip"><ArrowUpRight /></span></Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
