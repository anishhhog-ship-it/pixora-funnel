/**
 * Who runs Pixora Funnel. Used on the About, Contact, policy pages and the
 * founder section. Payment providers (Cashfree) check these details.
 *
 * Empty values are hidden on the site until they are filled in.
 */
export const COMPANY = {
  product: 'Pixora Funnel',
  legalName: 'Pixora Automations',
  website: 'https://funnel.pixoraautomations.com',
  mainSite: 'https://pixoraautomations.com',
  city: 'Jaipur, Rajasthan, India',
  /** Full registered or office address for Cashfree (to be provided). */
  address: '',
  phone: '+91 92573 78047',
  phoneHref: 'tel:+919257378047',
  email: 'support@pixoraautomations.com',
  whatsapp: `https://wa.me/919257378047?text=${encodeURIComponent('Hi Pixora, I have a question about Pixora Funnel.')}`,
  founder: {
    name: 'Anish Mitharwal',
    role: 'Founder, Pixora Automations',
    /** Public LinkedIn profile URL (to be provided). */
    linkedin: '',
    /** Photo in /public/media (640 x 640, shown as a round avatar). */
    photo: '/media/founder.jpg',
  },
  prices: { software: 2599, softwareWithNfc: 2999 },
} as const;

export const POLICY_UPDATED = 'December 5, 2026';
