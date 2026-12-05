import { COMPANY } from '@/config/company';

/**
 * What the website chatbot knows about Pixora Funnel. Each entry is matched
 * by its keywords (English, Hindi in Latin letters and common spellings).
 * Keep answers short, true and in plain words; update here when the product
 * or prices change. The same text is given to the optional AI as its facts.
 */

export interface ChatAction { label: string; href: string }

export interface ChatEntry {
  id: string;
  /** How the question appears as a suggestion chip. */
  question: string;
  /** Words or short phrases (lower case). Phrases score higher than single words. */
  keywords: string[];
  answer: string;
  actions?: ChatAction[];
  /** Follow-up suggestions (entry ids). */
  next?: string[];
}

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const SOFTWARE = inr(COMPANY.prices.software);
const WITH_NFC = inr(COMPANY.prices.softwareWithNfc);

export const ACT = {
  start: { label: 'Make my free preview', href: '/onboarding' },
  whatsapp: { label: 'WhatsApp us', href: COMPANY.whatsapp },
  login: { label: 'Log in', href: '/login' },
  download: { label: 'Get the app', href: '/download' },
  partner: { label: 'Partner program', href: '/partner-program' },
  refund: { label: 'Refund policy', href: '/refund-policy' },
  shipping: { label: 'Delivery policy', href: '/shipping-policy' },
  privacy: { label: 'Privacy policy', href: '/privacy' },
  contact: { label: 'Contact us', href: '/contact' },
  about: { label: 'About us', href: '/about' },
} satisfies Record<string, ChatAction>;

export const CHAT_KNOWLEDGE: ChatEntry[] = [
  {
    id: 'what',
    question: 'What is Pixora Funnel?',
    keywords: ['what is pixora', 'pixora funnel', 'what do you do', 'what does pixora do', 'about product', 'review funnel', 'explain pixora', 'samjhao', 'pixora kya'],
    answer: `Pixora Funnel helps local businesses get more Google reviews. You get your own review page with a QR code (and an optional NFC tap card). Happy customers scan it, pick their stars and get a ready-written review they can edit and post on Google in a few taps.`,
    actions: [ACT.start],
    next: ['how', 'price', 'setup'],
  },
  {
    id: 'how',
    question: 'How does it work?',
    keywords: ['how does it work', 'how it works', 'kaise kaam', 'kaise chalta', 'process', 'working', 'flow', 'customer scan', 'steps for customer'],
    answer: `1. Your customer scans your QR code or taps your NFC card.\n2. They choose 1 to 5 stars.\n3. With 4 or 5 stars they pick what they liked and get a ready-written review. They can edit it, then post it on Google from their own account.\n4. With 1 to 3 stars they can send you private feedback, so you can fix the problem.\n5. They then see a thank-you screen with your menu or catalogue and Call, WhatsApp and Directions buttons.`,
    actions: [ACT.start],
    next: ['price', 'nfc', 'setup'],
  },
  {
    id: 'price',
    question: 'How much does it cost?',
    keywords: ['price', 'cost', 'kitna', 'kitne', 'kitne ka', 'charges', 'charge', 'fees', 'fee', 'rate', 'pricing', 'paisa', 'paise', 'rupees', 'rs', 'amount', 'plan', 'plans', 'budget', 'mehnga', 'sasta', 'kimat', 'keemat'],
    answer: `One-time payment, no monthly fee:\n• Lifetime Software: ${SOFTWARE}\n• Lifetime Software + NFC card and stand delivered to you: ${WITH_NFC}\n\nYou can build and check your page for free first, and pay only when you want customers to use it.`,
    actions: [ACT.start],
    next: ['monthly', 'free', 'nfc'],
  },
  {
    id: 'monthly',
    question: 'Is there a monthly fee?',
    keywords: ['monthly', 'monthly fee', 'monthly charge', 'har mahine', 'per month', 'mahina', 'mahine', 'subscription', 'renew', 'renewal', 'yearly', 'every year', 'recurring', 'hidden charges', 'hidden cost', 'extra charge', 'lifetime'],
    answer: `No. You pay once and your page stays live for life. There is no subscription, nothing to renew and no hidden charges.`,
    next: ['price', 'free'],
  },
  {
    id: 'free',
    question: 'Can I try it for free?',
    keywords: ['free', 'trial', 'demo', 'try', 'free mein', 'muft', 'test', 'sample', 'preview', 'before paying', 'without paying'],
    answer: `Yes. Make your free preview in about 2 minutes and check every screen your customers will see. Customers see "not live yet" until you go live. You pay only when you're happy with it.`,
    actions: [ACT.start],
    next: ['setup', 'price'],
  },
  {
    id: 'setup',
    question: 'How do I set it up?',
    keywords: ['setup', 'set up', 'start', 'sign up', 'signup', 'register', 'create account', 'kaise banaye', 'kaise shuru', 'banana', 'get started', 'onboard', 'how to start', 'how long'],
    answer: `It takes about 2 minutes:\n1. Enter your WhatsApp number. No login, no password, no OTP.\n2. Paste your Google Maps share link.\n3. Check your business name, type and city.\n\nYour review page and QR code are ready straight away.`,
    actions: [ACT.start],
    next: ['mapslink', 'price', 'qr'],
  },
  {
    id: 'mapslink',
    question: 'Where do I find my Google Maps link?',
    keywords: ['maps link', 'google maps', 'share link', 'map link', 'find my link', 'link kaha', 'link kahan', 'location link', 'google link', 'paste link', 'listing link'],
    answer: `Open Google Maps, search your business and open it. Tap "Share", then "Copy link", and paste it in step 2. A link like maps.app.goo.gl/... works.`,
    actions: [ACT.start],
    next: ['nolisting', 'setup'],
  },
  {
    id: 'nolisting',
    question: "My business isn't on Google Maps",
    keywords: ['not on google', 'no google', 'not on maps', 'no listing', 'google business profile', 'gmb', 'business profile', 'listing nahi', 'map par nahi', 'not listed', 'verify google'],
    answer: `You need a Google Business Profile so customers can review you. You can create one for free at business.google.com. Once it shows on Google Maps, paste its share link here.`,
    next: ['mapslink', 'setup'],
  },
  {
    id: 'nfc',
    question: 'What is the NFC card?',
    keywords: ['nfc', 'tap card', 'card', 'stand', 'tap', 'smart card', 'standee', 'hardware', 'physical'],
    answer: `The NFC card and stand are printed with your QR code. Customers can tap their phone on it or scan it to open your review page. It comes with the ${WITH_NFC} plan and is delivered to your door in India.`,
    actions: [ACT.shipping],
    next: ['delivery', 'qr', 'price'],
  },
  {
    id: 'delivery',
    question: 'How long does delivery take?',
    keywords: ['delivery', 'deliver', 'shipping', 'ship', 'courier', 'dispatch', 'kab aayega', 'kab milega', 'days', 'track order', 'tracking', 'when will i get'],
    answer: `NFC orders are dispatched within 24 to 48 business hours and usually arrive in 3 to 5 days in India. If an item arrives damaged or doesn't work, tell us within 48 hours of delivery with a photo and we'll replace it free.`,
    actions: [ACT.shipping],
    next: ['nfc', 'refund'],
  },
  {
    id: 'qr',
    question: 'How do I get my QR code?',
    keywords: ['qr', 'qr code', 'scanner', 'print', 'download qr', 'poster', 'qr kaha'],
    answer: `Your QR code is ready as soon as you make your page. Open your dashboard, then QR, to download and print it. Put it on tables, the counter or the bill.`,
    actions: [ACT.login],
    next: ['nfc', 'how'],
  },
  {
    id: 'types',
    question: 'Which businesses can use it?',
    keywords: ['which business', 'restaurant', 'cafe', 'salon', 'clinic', 'gym', 'hotel', 'shop', 'store', 'doctor', 'dentist', 'school', 'coaching', 'spa', 'my business', 'kis business', 'category', 'industry', 'works for'],
    answer: `Any local business with a Google listing: restaurants, cafés, salons, clinics, gyms, hotels, shops, coaching centres, repair shops, home services and more. Type your business type in your own words and the review topics adapt to it.`,
    actions: [ACT.start],
    next: ['how', 'price'],
  },
  {
    id: 'posting',
    question: 'Do you post reviews for me?',
    keywords: ['fake review', 'post review', 'post for me', 'write review for me', 'auto review', 'buy reviews', 'genuine', 'real reviews', 'allowed', 'google policy', 'ban', 'safe'],
    answer: `No. Pixora never posts reviews. Your real customers post from their own Google account. Pixora only suggests wording they can change before posting.`,
    next: ['how', 'guarantee'],
  },
  {
    id: 'guarantee',
    question: 'How many reviews will I get?',
    keywords: ['how many reviews', 'guarantee', 'guaranteed', 'result', 'results', 'kitne review', 'increase reviews', 'rating increase', 'more reviews', 'ranking'],
    answer: `It depends on how many customers you ask. Pixora makes leaving a review take a few taps instead of minutes, so more of your happy customers finish it. We don't promise a fixed number.`,
    next: ['how', 'qr'],
  },
  {
    id: 'unhappy',
    question: 'What happens with unhappy customers?',
    keywords: ['bad review', 'negative', 'unhappy', 'complaint', 'low rating', '1 star', 'one star', 'feedback', 'private feedback', 'kharab', 'bura'],
    answer: `Customers who pick 1 to 3 stars can send you private feedback, which you see in your dashboard, so you can contact them and fix the problem.`,
    next: ['how', 'dashboard'],
  },
  {
    id: 'menu',
    question: 'Can I show my menu or products?',
    keywords: ['menu', 'catalogue', 'catalog', 'products', 'items', 'services list', 'price list', 'dishes'],
    answer: `Yes. Add your menu, products or services in the dashboard. After leaving a review, customers see them on the thank-you screen, with Call, WhatsApp and Directions buttons.`,
    next: ['dashboard', 'how'],
  },
  {
    id: 'dashboard',
    question: 'What can I see in my dashboard?',
    keywords: ['dashboard', 'analytics', 'report', 'reports', 'scans', 'stats', 'statistics', 'track', 'insights', 'data'],
    answer: `Your dashboard shows QR scans, star ratings, private feedback and reviews. From there you can also edit your page, download your QR, add your menu and get ready-made replies to your Google reviews.`,
    actions: [ACT.login],
    next: ['menu', 'reply'],
  },
  {
    id: 'reply',
    question: 'Can it reply to my Google reviews?',
    keywords: ['reply', 'replies', 'respond', 'auto reply', 'automatic reply', 'jawab', 'answer reviews'],
    answer: `Your dashboard has a reply helper: pick the star rating, get a ready reply, copy it and post it on Google. Automatic replies are coming soon.`,
    next: ['dashboard'],
  },
  {
    id: 'payment',
    question: 'How can I pay?',
    keywords: ['pay', 'payment', 'upi', 'gpay', 'phonepe', 'paytm', 'card', 'credit card', 'debit card', 'net banking', 'netbanking', 'emi', 'cashfree', 'payment method', 'kaise pay'],
    answer: `Pay online with UPI, cards, net banking or wallets. Payments are secured by Cashfree, and your page goes live as soon as the payment is confirmed.`,
    next: ['price', 'refund'],
  },
  {
    id: 'refund',
    question: 'What is your refund policy?',
    keywords: ['refund', 'money back', 'cancel', 'cancellation', 'paisa wapas', 'wapas', 'return'],
    answer: `Because you can check everything in the free preview first, software payments are generally not refundable once live. You get a full refund if you were charged twice, if your page wasn't activated within 48 hours, or if a fault on our side isn't fixed within 7 days. Ask within 7 days of payment.`,
    actions: [ACT.refund],
    next: ['payment', 'contact'],
  },
  {
    id: 'multiple',
    question: 'I have more than one branch',
    keywords: ['branch', 'branches', 'multiple', 'more than one', 'second business', 'another business', 'two shops', 'outlets', 'chain', 'locations'],
    answer: `Each branch needs its own page because each has its own Google listing. You can manage them from one account and switch between them in the dashboard. Each page goes live with its own one-time plan.`,
    next: ['price', 'setup'],
  },
  {
    id: 'edit',
    question: 'Can I change my details later?',
    keywords: ['change', 'edit', 'update', 'logo', 'colour', 'color', 'name change', 'customize', 'customise', 'design', 'badal'],
    answer: `Yes, any time. Open your dashboard, then Settings, to change your name, logo, colours, contact details or Google link.`,
    actions: [ACT.login],
    next: ['dashboard'],
  },
  {
    id: 'app',
    question: 'Is there a mobile app?',
    keywords: ['app', 'android', 'iphone', 'ios', 'play store', 'mobile app', 'download app', 'application'],
    answer: `Yes, it's free for business owners:\n- **Android:** download the app from our Get the app page and tap Install.\n- **iPhone:** open the same page in Safari and add Pixora Funnel to your home screen. It opens full screen like an app.`,
    actions: [ACT.download],
    next: ['dashboard'],
  },
  {
    id: 'login',
    question: "I can't log in",
    keywords: ['login', 'log in', 'sign in', 'password', 'forgot', 'account', 'cant login', 'locked', 'otp'],
    answer: `Use "Forgot password" on the login page to get a reset link by email. If you signed up with Google, tap "Continue with Google". Made a free preview with only your WhatsApp number? Open it on the same phone and tap "Save your login" in your dashboard. Still stuck? WhatsApp us.`,
    actions: [ACT.login, ACT.whatsapp],
  },
  {
    id: 'partner',
    question: 'Can I earn by selling Pixora?',
    keywords: ['partner', 'reseller', 'agency', 'affiliate', 'commission', 'earn', 'refer', 'referral', 'sell pixora', 'kamai', 'income'],
    answer: `Yes. Partners earn 10%, 12% or 15% on every sale depending on monthly volume, get a ₹1,000 ad fund, 30-day tracking and payouts around the 15th of each month.`,
    actions: [ACT.partner],
  },
  {
    id: 'contact',
    question: 'Talk to a person',
    keywords: ['human', 'person', 'agent', 'call', 'phone', 'contact', 'number', 'talk', 'baat', 'support', 'help', 'whatsapp', 'email', 'customer care'],
    answer: `Happy to help. WhatsApp or call us on ${COMPANY.phone}, or email ${COMPANY.email}. You can also leave your WhatsApp number here and we'll message you.`,
    actions: [ACT.whatsapp, ACT.contact],
  },
  {
    id: 'who',
    question: 'Who makes Pixora?',
    keywords: ['who', 'company', 'founder', 'owner', 'anish', 'pixora automations', 'trust', 'legit', 'genuine company', 'where are you', 'office', 'location', 'jaipur'],
    answer: `Pixora Funnel is made by Pixora Automations in ${COMPANY.city}, founded by ${COMPANY.founder.name}.`,
    actions: [ACT.about],
  },
  {
    id: 'privacy',
    question: 'Is my data safe?',
    keywords: ['data', 'privacy', 'safe', 'secure', 'security', 'personal information'],
    answer: `Yes. We only use your details to run your page, and payments are handled by Cashfree. You can read exactly what we keep in our privacy policy.`,
    actions: [ACT.privacy],
  },
];

export const GREETING_ANSWER = `Hi! I'm the Pixora assistant. Ask me anything about Pixora Funnel: price, setup, NFC cards or how reviews work.`;
export const THANKS_ANSWER = `You're welcome! Anything else I can help with?`;
export const FALLBACK_ANSWER = `I'm not sure about that one. Leave your WhatsApp number here and our team will message you, or tap "WhatsApp us".`;
export const LEAD_SAVED_ANSWER = `Thanks! Our team will WhatsApp you shortly. Meanwhile, you can make your free preview in about 2 minutes.`;

export const STARTER_QUESTIONS = ['price', 'how', 'free', 'nfc'];

/** All facts as plain text, for the optional AI model. */
export function knowledgeAsText(): string {
  return CHAT_KNOWLEDGE.map((e) => `Q: ${e.question}\nA: ${e.answer}`).join('\n\n');
}
