'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, MessageSquare, RefreshCw, Sparkles, Star } from 'lucide-react';
import { businessService } from '@/services';
import { suggestReply } from '@/services/replySuggestions';
import { PortalCard, PortalLoadingState, PortalPageHeader } from '@/components/client-portal/PortalUI';
import type { Business } from '@/types';

/** Reply to Google reviews: a free reply helper now; automatic posting once Google approves access. */
export default function AutoReplyPage() {
  const [business, setBusiness] = useState<Business | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [rating, setRating] = useState(5);
  const [variant, setVariant] = useState(0);
  const [reply, setReply] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    businessService.getActiveBusiness().then(setBusiness).finally(() => setLoading(false));
  }, []);

  if (loading) return <PortalLoadingState label="Loading" />;

  const businessName = business?.name || 'our business';
  const suggest = (next = variant) => {
    setReply(suggestReply({ name, rating, businessName, variant: next }));
    setCopied(false);
  };
  const another = () => {
    const next = variant + 1;
    setVariant(next);
    suggest(next);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reply);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard blocked */ }
  };
  const googleUrl = business?.googleMapsUrl || (business?.googlePlaceId?.startsWith('ChI') ? `https://www.google.com/maps/place/?q=place_id:${business.googlePlaceId}` : '');

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-8">
      <PortalPageHeader
        eyebrow="Reviews"
        title="Reply to reviews"
        description="Replying to every review shows customers you care and helps your Google profile. Use the reply helper below, then paste the reply on Google."
      />

      <PortalCard className="p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-[17px] font-semibold text-[#0B0F0C]"><MessageSquare className="h-5 w-5 text-[#008044]" />Reply helper</h2>
        <p className="mt-1 text-[14px] text-[#4F5852]">Free, ready-made replies. Edit them however you like.</p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-[14px] font-medium text-[#1D2420]">Customer&apos;s name <span className="font-normal text-[#8A938D]">(optional)</span></span>
            <input className="h-12 w-full rounded-xl border border-[#DFE3DF] bg-white px-3 outline-none focus:border-[#00AD5C] focus:ring-4 focus:ring-[#00AD5C]/15" value={name} onChange={(e) => setName(e.target.value)} placeholder="Riya" />
          </label>
          <div>
            <span className="mb-1.5 block text-[14px] font-medium text-[#1D2420]">Their rating</span>
            <div className="flex gap-1.5" role="radiogroup" aria-label="Star rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => setRating(n)} className={`flex h-12 flex-1 items-center justify-center rounded-xl border ${n <= rating ? 'border-[#F5B400] bg-[#FFF8E1]' : 'border-[#DFE3DF] bg-white'}`}>
                  <Star className={`h-5 w-5 ${n <= rating ? 'fill-[#F5B400] text-[#F5B400]' : 'text-[#B9C1BB]'}`} />
                </button>
              ))}
            </div>
          </div>
        </div>

        <button type="button" onClick={() => suggest()} className="mt-5 inline-flex h-12 items-center gap-2 rounded-xl bg-black px-5 text-[15px] font-semibold text-white hover:bg-[#1D2420]">
          <Sparkles className="h-4 w-4 text-[#CEF993]" />Suggest a reply
        </button>

        {reply && (
          <div className="mt-5 rounded-2xl border border-[#DBEFD2] bg-[#F4FEE7] p-4">
            <textarea className="min-h-[110px] w-full resize-y rounded-xl border border-[#DBEFD2] bg-white p-3 text-[15px] leading-relaxed text-[#0B0F0C] outline-none focus:border-[#00AD5C]" value={reply} onChange={(e) => setReply(e.target.value)} aria-label="Suggested reply" />
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={copy} className="inline-flex h-11 items-center gap-2 rounded-xl bg-black px-4 text-[14px] font-semibold text-white">
                {copied ? <Check className="h-4 w-4 text-[#CEF993]" /> : <Copy className="h-4 w-4" />}{copied ? 'Copied' : 'Copy reply'}
              </button>
              <button type="button" onClick={another} className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#DFE3DF] bg-white px-4 text-[14px] font-semibold text-[#1D2420]">
                <RefreshCw className="h-4 w-4" />Another suggestion
              </button>
              {googleUrl && (
                <a href={googleUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#DFE3DF] bg-white px-4 text-[14px] font-semibold text-[#1D2420]">
                  Open my Google reviews<ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        )}
      </PortalCard>

      <PortalCard className="p-5 sm:p-6">
        <span className="inline-flex rounded-full bg-[#FFF4D6] px-2.5 py-1 text-[12px] font-semibold text-[#8A5A00]">Coming soon</span>
        <h2 className="mt-3 text-[17px] font-semibold text-[#0B0F0C]">Automatic replies on Google</h2>
        <p className="mt-1.5 text-[14.5px] leading-relaxed text-[#4F5852]">
          Pixora will be able to post replies on Google for you once Google approves our Business Profile access. We will let you know in your dashboard notifications as soon as it is ready. Until then, the reply helper above is free to use as often as you like.
        </p>
      </PortalCard>
    </div>
  );
}
