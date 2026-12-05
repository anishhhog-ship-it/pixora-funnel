import type { Metadata } from 'next';
import HomeHeader from '@/components/home/HomeHeader';
import SiteFooter from '@/components/home/SiteFooter';
import { COMPANY, OPERATED_BY } from '@/config/company';

export const metadata: Metadata = {
  title: 'Contact us',
  description: `Contact ${COMPANY.legalName} for ${COMPANY.product} sales, support and orders.`,
};

export default function ContactPage() {
  return (
    <div className="pxb" style={{ background: '#fff', minHeight: '100vh' }}>
      <HomeHeader />
      <main className="pxl">
        <header className="pxl-head">
          <span className="pxb-eb">Contact</span>
          <h1 className="pxl-h1">We reply fast on WhatsApp.</h1>
          <p className="pxl-intro">Questions about {COMPANY.product}, your order or your account? Reach {COMPANY.legalName} any of these ways.</p>
          <p className="pxl-meta">{OPERATED_BY}.</p>
        </header>
        <div className="pxa-cards">
          <a className="pxa-card" href={COMPANY.whatsapp} target="_blank" rel="noopener noreferrer"><span>💬</span><span><b>WhatsApp</b><small>{COMPANY.phone}</small></span></a>
          <a className="pxa-card" href={COMPANY.phoneHref}><span>📞</span><span><b>Call</b><small>{COMPANY.phone}</small></span></a>
          <a className="pxa-card" href={`mailto:${COMPANY.email}`}><span>✉️</span><span><b>Email</b><small>{COMPANY.email}</small></span></a>
          <div className="pxa-card"><span>📍</span><span><b>{COMPANY.legalName}</b><small>{COMPANY.address || COMPANY.city}</small></span></div>
        </div>
        <section className="pxl-sec">
          <h2><span>·</span>Business details</h2>
          <div className="pxl-body">
            <p><strong>Legal name:</strong> {COMPANY.legalOwner} (owner)<br /><strong>Business name:</strong> {COMPANY.legalName}<br /><strong>Product:</strong> {COMPANY.product} ({COMPANY.website.replace('https://', '')})<br /><strong>Location:</strong> {COMPANY.address || COMPANY.city}</p>
            <p>Read our <a href="/terms">Terms</a>, <a href="/privacy">Privacy Policy</a>, <a href="/refund-policy">Refund &amp; Cancellation Policy</a> and <a href="/shipping-policy">Shipping &amp; Delivery Policy</a>.</p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
