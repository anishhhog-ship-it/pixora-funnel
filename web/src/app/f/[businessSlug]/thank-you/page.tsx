'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { businessService, analyticsService, normalizeBusinessCategory } from '@/services';
import { getCatalogTerminology } from '@/config/businessCategories';
import { clearLeftForGoogle } from '@/services/funnelReturn';
import { Business } from '@/types';
import { Check, ExternalLink, Globe, Heart, MessageCircle, Navigation, Phone, RotateCcw, Share2, ShoppingBag, Utensils } from 'lucide-react';

/** wa.me needs the full international number; Indian 10-digit numbers get 91. */
function whatsappNumber(phone?: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  return '';
}

export default function ThankYouPage() {
  const router = useRouter();
  const routeParams = useParams();
  const businessSlug = (routeParams?.businessSlug as string) || 'your-business';
  const [business, setBusiness] = useState<Business | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [shared, setShared] = useState(false);

  useEffect(() => {
    analyticsService.trackEvent('thank_you_view', { slug: businessSlug });
    let isActive = true;
    businessService.getBusinessBySlug(businessSlug)
      .then((result) => {
        if (isActive) setBusiness(result);
      })
      .catch(() => {
        if (isActive) setLoadError(true);
      })
      .finally(() => {
        setIsLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, [businessSlug]);

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-sm rounded-[32px] border border-white/30 bg-white/80 p-8 shadow-2xl backdrop-blur-md" role="status" aria-live="polite">
        <div className="mx-auto mb-5 h-20 w-20 rounded-full bg-white/50 funnel-skeleton" />
        <div className="mx-auto mb-3 h-8 w-2/3 rounded-full bg-white/50 funnel-skeleton" />
        <div className="mx-auto h-3 w-4/5 rounded-full bg-white/40 funnel-skeleton" />
        <span className="sr-only">Loading confirmation…</span>
      </div>
    );
  }

  if (loadError || !business) {
    return (
      <div className="mx-auto w-full max-w-sm rounded-[32px] border border-white/40 bg-white/95 p-7 text-center text-slate-900 shadow-2xl backdrop-blur-md" role="alert">
        <h2 className="font-serif text-2xl font-bold">Confirmation unavailable</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">We could not load the business details for this confirmation. You can return to the public page.</p>
        <Button type="button" onClick={() => router.push(`/f/${businessSlug}`)} className="funnel-focus-ring mt-5 h-11 w-full rounded-full text-white">Return to public page</Button>
      </div>
    );
  }

  const categoryConfig = normalizeBusinessCategory(business.category);
  const terms = getCatalogTerminology(business.category);
  const primaryColor = business?.theme?.primaryColor || categoryConfig.defaultPrimaryColor || '#006B38';
  const businessName = business?.name || 'Your Business';
  const showCatalog = categoryConfig.menuEnabled && business.theme?.menuEnabled !== false;
  const wa = whatsappNumber(business.phone);
  const pageUrl = typeof window !== 'undefined' ? `${window.location.origin}/f/${businessSlug}` : '';

  const explore: Array<{ label: string; href: string; icon: typeof Phone; external?: boolean }> = [];
  if (business.phone) explore.push({ label: 'Call', href: `tel:${business.phone.replace(/[^\d+]/g, '')}`, icon: Phone });
  if (wa) explore.push({ label: 'WhatsApp', href: `https://wa.me/${wa}`, icon: MessageCircle, external: true });
  if (business.googleMapsUrl) explore.push({ label: 'Directions', href: business.googleMapsUrl, icon: Navigation, external: true });
  if (business.website) explore.push({ label: 'Website', href: business.website, icon: Globe, external: true });

  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: businessName, url: pageUrl });
      } else {
        await navigator.clipboard.writeText(pageUrl);
        setShared(true);
        setTimeout(() => setShared(false), 2000);
      }
    } catch { /* closed or blocked */ }
  };

  return (
    <div className="flex flex-col items-center justify-center animate-in fade-in duration-500 h-full w-full max-w-sm mx-auto relative z-10 pt-4 pb-8">

      <div className="flex w-full flex-col items-center rounded-[32px] border border-white/50 bg-[#F7F8F5]/98 p-6 text-center shadow-[0_24px_70px_rgba(0,0,0,0.24)] backdrop-blur-md sm:p-8">

        {/* Animated Celebratory Checkmark */}
        <div className="relative mb-5 flex items-center justify-center">
          {/* Confetti rays */}
          <div className="absolute -top-3 left-1 w-1.5 h-4 bg-amber-400 -rotate-45 rounded-full"></div>
          <div className="absolute -top-3 right-1 w-1.5 h-4 bg-emerald-600 rotate-45 rounded-full"></div>
          <div className="absolute top-6 -left-4 w-4 h-1.5 bg-[#006B38] rotate-12 rounded-full"></div>
          <div className="absolute top-6 -right-4 w-4 h-1.5 bg-amber-500 -rotate-12 rounded-full"></div>

          <div className="w-20 h-20 bg-[#E8F2EC] rounded-full flex items-center justify-center relative z-10 shadow-inner">
            <Check className="w-10 h-10 text-[#006B38]" strokeWidth={3} />
          </div>
        </div>

        <h2
          className="text-3xl sm:text-4xl font-serif font-bold text-[#006B38] mb-2 leading-tight"
          style={{ fontFamily: "var(--font-sans)" }}
        >
          Thank You!
        </h2>
        <p className="text-gray-700 font-medium text-sm sm:text-base mb-6 max-w-[260px] leading-relaxed">
          Thanks for sharing your experience with {businessName} on Google.
        </p>

        {/* Heart appreciation highlight box */}
        <div className="bg-[#EBF3EE] rounded-2xl p-4 mb-6 w-full border border-[#D5E5DC]">
           <div className="flex justify-center mb-1.5">
             <Heart className="w-5 h-5 text-[#8FCB3A] fill-[#8FCB3A]/20" />
           </div>
           <p className="text-xs text-gray-800 font-medium leading-relaxed">
             Your feedback means a lot to us and helps more people discover {businessName}.
           </p>
        </div>

        {/* Explore the store: menu or catalogue first */}
        {showCatalog && (
          <Button
            className="funnel-focus-ring mb-3 h-13 w-full cursor-pointer rounded-full text-base font-semibold text-white shadow-lg transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl"
            style={{ backgroundColor: primaryColor }}
            size="lg"
            onClick={() => router.push(`/f/${businessSlug}/menu`)}
          >
            <div className="w-7 h-7 rounded-full border border-white/30 flex items-center justify-center mr-2.5 bg-white/10">
              {terms.isFood ? <Utensils className="w-3.5 h-3.5" /> : <ShoppingBag className="w-3.5 h-3.5" />}
            </div>
            <span>{categoryConfig.postCompletionCTA || `Explore our ${terms.mobileNavLabel.toLowerCase()}`}</span>
            <span className="ml-1.5">→</span>
          </Button>
        )}

        {(explore.length > 0 || pageUrl) && (
          <div className="mb-6 w-full">
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-500">Explore {businessName}</p>
            <div className="grid grid-cols-4 gap-2">
              {explore.map(({ label, href, icon: Icon, external }) => (
                <a
                  key={label}
                  href={href}
                  {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  className="funnel-focus-ring flex flex-col items-center gap-1.5 rounded-2xl border border-gray-200/80 bg-white px-1 py-3 text-[11px] font-semibold text-gray-800 transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: `${primaryColor}14`, color: primaryColor }}>
                    <Icon className="h-4 w-4" />
                  </span>
                  {label}
                </a>
              ))}
              <button
                type="button"
                onClick={share}
                className="funnel-focus-ring flex flex-col items-center gap-1.5 rounded-2xl border border-gray-200/80 bg-white px-1 py-3 text-[11px] font-semibold text-gray-800 transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: `${primaryColor}14`, color: primaryColor }}>
                  <Share2 className="h-4 w-4" />
                </span>
                {shared ? 'Copied' : 'Share'}
              </button>
            </div>
          </div>
        )}

        {/* Didn't finish posting? */}
        <div className="mb-5 w-full rounded-2xl border border-gray-200/80 bg-white p-3.5 text-left">
          <p className="text-xs font-semibold text-gray-800">Didn&apos;t finish posting?</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-gray-500">Your review is copied. Open Google, paste it and tap Post.</p>
          <div className="mt-2.5 flex gap-2">
            {business.googleReviewUrl && (
              <a
                href={business.googleReviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="funnel-focus-ring flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full text-xs font-semibold text-white"
                style={{ backgroundColor: primaryColor }}
              >
                Open Google <ExternalLink className="h-3 w-3" />
              </a>
            )}
            <button
              type="button"
              onClick={() => { clearLeftForGoogle(businessSlug); router.push(`/f/${businessSlug}`); }}
              className="funnel-focus-ring flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full border border-gray-200 text-xs font-semibold text-gray-700"
            >
              <RotateCcw className="h-3 w-3" /> Write again
            </button>
          </div>
        </div>

        {/* 3 Pillar Category Features */}
        <div className="grid grid-cols-3 gap-2 w-full pt-5 border-t border-gray-200/80">
          {(categoryConfig.footerFeatures || [
             { label: 'Feedback received', icon: 'Check' },
             { label: 'Public choice', icon: 'Heart' },
             { label: 'Thank you', icon: 'Sparkles' },
          ]).map((feat: { label: string; icon: string }, idx: number) => (
            <div key={idx} className="flex flex-col items-center text-center">
               <div className="mb-1.5 flex h-9 w-9 items-center justify-center rounded-full border border-[#FED7AA]/60 bg-[#FFF7ED]">
                <Heart className="w-4 h-4 text-[#8B5E34]" />
              </div>
              <span className="text-[10px] font-semibold text-gray-700 leading-tight">
                {feat.label}
              </span>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}
