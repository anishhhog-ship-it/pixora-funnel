'use client';

import { useCallback, useEffect, useState } from 'react';
import { Copy, Check, MessageCircle, QrCode, Plus, X, Loader2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { partnerFetch } from '@/lib/partnerClient';
import { usePartner } from '../PartnerContext';
import { ErrorNote, PageHeader, inputClass } from '../components';

interface LinkRow { id: string; label: string; status: string; url: string; campaign: { id: string; name: string; status: string } | null }
interface Campaign { id: string; name: string; utm_campaign: string; status: string }
interface CampaignStats { id: string; clicks: number; sales: number }

const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  approved: { text: 'Approved', cls: 'bg-[#E5F5EF] text-[#155E4B]' },
  active: { text: 'Running', cls: 'bg-[#E5F5EF] text-[#155E4B]' },
  pending_approval: { text: 'Waiting for approval', cls: 'bg-[#FFF4DB] text-[#8A5A00]' },
  paused: { text: 'Paused', cls: 'bg-[#F1F3EF] text-[#5E625F]' },
  rejected: { text: 'Rejected', cls: 'bg-rose-50 text-rose-700' },
  ended: { text: 'Ended', cls: 'bg-[#F1F3EF] text-[#5E625F]' },
};

export default function PartnerLinksPage() {
  const me = usePartner();
  const [links, setLinks] = useState<LinkRow[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [stats, setStats] = useState<Record<string, CampaignStats>>({});
  const [windows, setWindows] = useState({ click: 30, purchase: 30 });
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [sheet, setSheet] = useState<null | 'link' | 'campaign'>(null);

  const load = useCallback(async () => {
    try {
      const [l, c, a] = await Promise.all([
        partnerFetch<{ links: LinkRow[]; attributionWindowDays: number; firstPurchaseWindowDays: number }>('/api/partners/links'),
        partnerFetch<{ campaigns: Campaign[] }>('/api/partners/campaigns'),
        partnerFetch<{ campaigns: CampaignStats[] }>('/api/partners/activity?period=all'),
      ]);
      setLinks(l.links);
      setWindows({ click: l.attributionWindowDays, purchase: l.firstPurchaseWindowDays });
      setCampaigns(c.campaigns);
      setStats(Object.fromEntries(a.campaigns.map((s) => [s.id, s])));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your links.');
    }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      setError('Copy failed. Long-press the link to copy it.');
    }
  };
  const whatsapp = (url: string) => {
    window.open(`https://wa.me/?text=${encodeURIComponent(`Get more Google reviews with Pixora Funnel: ${url}`)}`, '_blank', 'noopener');
  };

  return (
    <>
      <PageHeader title="Tracking links" subtitle="Use these in your ads. Signups are credited to you automatically." />
      <main className="flex flex-col gap-3.5 px-[18px] pt-3">
        <ErrorNote message={error} />

        <section aria-label="Your partner link" className="flex flex-col gap-3 rounded-[22px] border border-[#ECEEEA] bg-white p-4">
          <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#008044]">Your partner link</span>
          <div className="rounded-[14px] border border-dashed border-[#DBEFD2] bg-[#F7F8F5] p-3">
            <span className="block truncate font-mono text-[13px] font-semibold text-[#00763F]">{me.trackingUrl.replace(/^https?:\/\//, '')}</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button type="button" onClick={() => copy(me.trackingUrl, 'main')} className="flex h-[46px] items-center justify-center gap-1.5 rounded-xl bg-black text-[13px] font-bold text-white">
              {copied === 'main' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied === 'main' ? 'Copied' : 'Copy'}
            </button>
            <button type="button" onClick={() => whatsapp(me.trackingUrl)} className="flex h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[#BFE8D6] bg-[#E5F5EF] text-[13px] font-bold text-[#155E4B]">
              <MessageCircle className="h-4 w-4" />WhatsApp
            </button>
            <button type="button" onClick={() => setShowQr((v) => !v)} aria-expanded={showQr} className="flex h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[#DEE3DA] bg-white text-[13px] font-bold">
              <QrCode className="h-4 w-4" />QR
            </button>
          </div>
          {showQr && (
            <div className="flex justify-center rounded-2xl bg-white p-3">
              <QRCodeSVG value={me.trackingUrl} size={180} level="M" />
            </div>
          )}
        </section>

        <section aria-label="How credit works" className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-[#F4FEE7] p-3"><div className="text-xl font-semibold text-[#00763F]">{windows.click} days</div><div className="text-[11.5px] leading-snug text-[#00763F]">from your ad click to the customer signing up</div></div>
          <div className="rounded-2xl bg-[#E5F5EF] p-3"><div className="text-xl font-semibold text-[#155E4B]">+{windows.purchase} days</div><div className="text-[11.5px] leading-snug text-[#155E4B]">after signup for their first payment</div></div>
        </section>

        <section aria-label="Campaign links" className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between"><h2 className="text-base font-semibold">Campaign links</h2><span className="text-xs text-[#5E625F]">{links.length} {links.length === 1 ? 'link' : 'links'}</span></div>
          {links.length === 0 && <p className="rounded-2xl border border-[#ECEEEA] bg-white p-4 text-[13px] text-[#5E625F]">Create a link for each ad or campaign to see which one brings sales.</p>}
          {links.map((link) => {
            const st = link.campaign ? STATUS_LABEL[link.campaign.status] : null;
            const s = link.campaign ? stats[link.campaign.id] : undefined;
            return (
              <div key={link.id} className="flex flex-col gap-2 rounded-[18px] border border-[#ECEEEA] bg-white p-3.5">
                <div className="flex items-center justify-between gap-2"><span className="text-sm font-bold">{link.label}</span>{st && <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${st.cls}`}>{st.text}</span>}</div>
                {link.campaign && <span className="text-xs text-[#5E625F]">{link.campaign.name}</span>}
                {s && <div className="flex gap-3.5 text-xs text-[#3A3F3B]"><span><strong>{s.clicks}</strong> clicks</span><span><strong>{s.sales}</strong> {s.sales === 1 ? 'sale' : 'sales'}</span></div>}
                {link.campaign?.status === 'pending_approval' && <p className="text-xs text-[#6B6F6C]">Clicks are credited to this campaign once Pixora approves it.</p>}
                <div className="flex gap-2">
                  <button type="button" onClick={() => copy(link.url, link.id)} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#DEE3DA] text-[13px] font-semibold">{copied === link.id ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied === link.id ? 'Copied' : 'Copy link'}</button>
                  <button type="button" onClick={() => whatsapp(link.url)} aria-label={`Share ${link.label} on WhatsApp`} className="flex h-10 w-12 items-center justify-center rounded-xl border border-[#BFE8D6] bg-[#E5F5EF] text-[#155E4B]"><MessageCircle className="h-4 w-4" /></button>
                </div>
              </div>
            );
          })}
        </section>

        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={() => setSheet('link')} className="flex h-[52px] items-center justify-center gap-2 rounded-[14px] bg-black text-[15px] font-bold text-white"><Plus className="h-[18px] w-[18px]" />New link</button>
          <button type="button" onClick={() => setSheet('campaign')} className="flex h-[52px] items-center justify-center gap-2 rounded-[14px] border border-[#DEE3DA] bg-white text-[15px] font-bold">Propose campaign</button>
        </div>
      </main>

      {sheet && (
        <Sheet title={sheet === 'link' ? 'New campaign link' : 'Propose a campaign'} onClose={() => setSheet(null)}>
          {sheet === 'link'
            ? <NewLinkForm campaigns={campaigns} onDone={() => { setSheet(null); load(); }} />
            : <NewCampaignForm onDone={() => { setSheet(null); load(); }} />}
        </Sheet>
      )}
    </>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0D0F0E]/50" role="dialog" aria-modal="true" aria-label={title}>
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(env(safe-area-inset-bottom),20px)]">
        <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-semibold">{title}</h2><button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E9E2]"><X className="h-4 w-4" /></button></div>
        {children}
      </div>
    </div>
  );
}

function NewLinkForm({ campaigns, onDone }: { campaigns: Campaign[]; onDone: () => void }) {
  const [label, setLabel] = useState('');
  const [campaignId, setCampaignId] = useState('');
  const [utmSource, setUtmSource] = useState('facebook');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) { setError('Give the link a name'); return; }
    setBusy(true); setError(null);
    try {
      await partnerFetch('/api/partners/links', { method: 'POST', body: JSON.stringify({ label, campaignId: campaignId || undefined, utmSource, utmMedium: 'paid_social' }) });
      onDone();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not create link'); setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3.5" noValidate>
      <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-[#2A2E2B]">Link name<input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Jaipur salons — Reels" className={inputClass} /></label>
      <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-[#2A2E2B]">Campaign (optional)
        <select value={campaignId} onChange={(e) => setCampaignId(e.target.value)} className={inputClass}>
          <option value="">No campaign</option>
          {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}{c.status === 'pending_approval' ? ' (waiting for approval)' : ''}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-[#2A2E2B]">Traffic source
        <select value={utmSource} onChange={(e) => setUtmSource(e.target.value)} className={inputClass}>
          <option value="facebook">Facebook</option><option value="instagram">Instagram</option><option value="whatsapp">WhatsApp</option><option value="other">Other</option>
        </select>
      </label>
      <ErrorNote message={error} />
      <button type="submit" disabled={busy} className="flex h-[52px] items-center justify-center gap-2 rounded-[14px] bg-black text-[15px] font-bold text-white disabled:opacity-70">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Create link</button>
    </form>
  );
}

function NewCampaignForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [metaCampaignId, setMetaCampaignId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !/^[A-Za-z0-9_\-.]{2,80}$/.test(code)) { setError('Enter a name and a short code (letters, numbers, - _ .)'); return; }
    if (metaCampaignId && !/^[0-9]{5,30}$/.test(metaCampaignId)) { setError('Meta campaign ID must be numbers only'); return; }
    setBusy(true); setError(null);
    try {
      await partnerFetch('/api/partners/campaigns', { method: 'POST', body: JSON.stringify({ name, utmCampaign: code, metaCampaignId: metaCampaignId || undefined }) });
      onDone();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not propose campaign'); setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3.5" noValidate>
      <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-[#2A2E2B]">Campaign name<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Restaurants — carousel" className={inputClass} /></label>
      <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-[#2A2E2B]">Campaign code<input value={code} onChange={(e) => setCode(e.target.value.trim())} placeholder="food_carousel" autoCapitalize="none" className={inputClass} /></label>
      <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-[#2A2E2B]">Meta campaign ID (optional)<input value={metaCampaignId} onChange={(e) => setMetaCampaignId(e.target.value.trim())} inputMode="numeric" placeholder="120211558840" className={inputClass} /></label>
      <p className="text-xs text-[#6B6F6C]">Pixora approves campaigns before they count. You run them from your own Meta ad account.</p>
      <ErrorNote message={error} />
      <button type="submit" disabled={busy} className="flex h-[52px] items-center justify-center gap-2 rounded-[14px] bg-black text-[15px] font-bold text-white disabled:opacity-70">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Send for approval</button>
    </form>
  );
}
