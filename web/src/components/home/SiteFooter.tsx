import { PixoraLogo } from '@/components/brand/PixoraBrand';
import { COMPANY } from '@/config/company';

export const WHATSAPP_URL = `https://wa.me/919257378047?text=${encodeURIComponent('Hi Pixora, I have a question about Pixora Funnel.')}`;

export default function SiteFooter() {
  const col = (title: string, links: Array<[string, string]>) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <span style={{ fontWeight: 600 }}>{title}</span>
      {links.map(([label, href]) => <a key={label} href={href} style={{ color: 'var(--pxb-tx)', textDecoration: 'none' }}>{label}</a>)}
    </div>
  );
  return (
    <footer style={{ borderTop: '1px solid var(--pxb-hair)', marginTop: 56 }}>
      <div className="pxb-wrap" style={{ paddingTop: 40, paddingBottom: 110, display: 'flex', justifyContent: 'space-between', gap: 36, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 320 }}>
          <PixoraLogo size={32} />
          <span style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--pxb-mu)' }}>A product of <a href="https://pixoraautomations.com" style={{ color: 'inherit' }}>Pixora Automations</a>, {COMPANY.city}. Owned and operated by {COMPANY.legalOwner}.</span>
        </div>
        <div style={{ display: 'flex', gap: 44, flexWrap: 'wrap', fontSize: 14.5 }}>
          {col('Product', [['Features', '/#features'], ['Pricing', '/#pricing'], ['FAQ', '/#faq'], ['Get the app', '/download'], ['Log in', '/login'], ['Partner program', '/partner-program']])}
          {col('Company', [['About us', '/about'], ['Contact', '/contact'], ['Review guide', '/blog/what-is-a-review-funnel']])}
          {col('Policies', [['Terms', '/terms'], ['Privacy', '/privacy'], ['Refunds & cancellation', '/refund-policy'], ['Shipping & delivery', '/shipping-policy'], ['Delete your account', '/delete-account']])}
          {col('Contact', [['+91 92573 78047', 'tel:+919257378047'], ['WhatsApp us', WHATSAPP_URL], ['support@pixoraautomations.com', 'mailto:support@pixoraautomations.com']])}
        </div>
      </div>
    </footer>
  );
}
