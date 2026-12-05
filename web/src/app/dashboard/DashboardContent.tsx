'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { 
  Home, 
  Star, 
  MessageSquare, 
  UtensilsCrossed, 
  QrCode, 
  BarChart2, 
  Users, 
  Settings, 
  Crown, 
  Bell,
  ExternalLink,
  ChevronDown,
  PlusCircle,
  Sparkles,
  Check,
  ShieldCheck,
  LogOut,
  User as UserIcon,
  X,
  Store,
  Key,
  CheckCircle2,
  AlertCircle,
  Smartphone,
  ArrowRight,
  BookOpen,
  LifeBuoy,
  Lock,
  Eye,
  LayoutGrid,
  type LucideIcon,
} from 'lucide-react';
import { PixoraLogo } from '@/components/brand/PixoraBrand';
import { cn } from '@/lib/utils';
import { PORTAL_FOCUS_RING } from '@/components/client-portal/PortalUI';
import { 
  authService, 
  businessService, 
  trialService, 
  getCatalogTerminology, 
  notificationService, 
  NotificationItem 
} from '@/services';
import { Business } from '@/types';
import PaymentGatewayModal from '@/components/payment/CashfreeCheckoutModal';
import PwaInstallPrompt from '@/components/PwaInstallPrompt';
import { isBusinessAccessExpired } from '@/services/businessAccess';
import { SaveLoginBanner, useAnonymousUser } from '@/components/auth/SaveLogin';

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function CreditCard({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="20" height="14" x="2" y="5" rx="2" />
      <line x1="2" x2="22" y1="10" y2="10" />
    </svg>
  );
}

function PageTitle(pathname: string, businessName: string) {
  const map: Record<string, { title: string; subtitle: string }> = {
    '/dashboard': { 
      title: 'Overview',
      subtitle: `How ${businessName} is doing on Google`
    },
    '/dashboard/reviews': { 
      title: 'Reviews', 
      subtitle: 'Manage and respond to all your Google reviews in one place.' 
    },
    '/dashboard/auto-reply': { 
      title: 'Reply to reviews',
      subtitle: 'Free reply helper for your Google reviews.'
    },
    '/dashboard/menu': { 
      title: 'Menu Management', 
      subtitle: 'Edit and manage your business catalog & menu instantly.' 
    },
    '/dashboard/qr': { 
      title: 'QR Codes', 
      subtitle: 'Create and download print-ready QR table stands & stands.' 
    },
    '/dashboard/store': {
      title: 'Pixora Store',
      subtitle: 'Request NFC cards, acrylic stands and branded hardware bundles.'
    },
    '/dashboard/analytics': { 
      title: 'Analytics', 
      subtitle: 'Track review velocity, QR scans, customer actions and ratings.' 
    },
    '/dashboard/customers': { 
      title: 'Customers', 
      subtitle: 'Manage your customer database and loyalty program.' 
    },
    '/dashboard/settings': { 
      title: 'Settings', 
      subtitle: 'Manage your profile, brand theme, hours and integrations.' 
    },
    '/dashboard/support': { 
      title: 'Help & support',
      subtitle: 'Get help with your page, QR codes and NFC cards.'
    },
  };
  return map[pathname] || { title: 'Dashboard', subtitle: '' };
}

function hasExpiredBusinessAccess(business: Business | null): boolean {
  if (!business) return false;
  return isBusinessAccessExpired({
    status: business.planStatus,
    plan_status: business.planStatus,
    trial_expires_at: business.trialExpiresAt,
  });
}

function ExpiredDashboardGate({ businessName, onActivate }: { businessName: string; onActivate: () => void }) {
  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-xl items-center justify-center">
      <section className="w-full rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-xl sm:p-10" role="alert">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <Lock className="h-8 w-8" aria-hidden="true" />
        </div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-rose-600">Dashboard locked</p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Your 24-hour trial has ended</h2>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-600">
          The customer funnel and dashboard for <strong>{businessName}</strong> are paused. Activate a lifetime plan to restore access.
        </p>
        <button
          type="button"
          onClick={onActivate}
          className="mt-6 inline-flex items-center justify-center rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-md transition hover:bg-blue-700"
        >
          Activate lifetime access
        </button>
      </section>
    </div>
  );
}

export default function DashboardContent({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { anonymous: noLogin } = useAnonymousUser();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryBiz = searchParams.get('business');

  const [activeBusiness, setActiveBusiness] = useState<Business | null>(null);
  const [allBusinesses, setAllBusinesses] = useState<Business[]>([]);
  const [isInitializing, setIsInitializing] = useState(true);
  const [noBusinessAttached, setNoBusinessAttached] = useState(false);
  const [showBizSwitcher, setShowBizSwitcher] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showMobileNav, setShowMobileNav] = useState(false);
  // ?golive=1 (from Pixora's WhatsApp offer links) opens the plan picker straight away.
  const [showUpgradeModal, setShowUpgradeModal] = useState(() => searchParams.get('golive') === '1');
  const [showGatewayModal, setShowGatewayModal] = useState(false);
  const [gatewayPlan, setGatewayPlan] = useState({
    planId: 'lifetime_software',
    planName: 'Lifetime Software',
    amount: 2599,
  });

  // Live Notifications State
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  // Additional Shop Account Modal State
  const [showAddBusinessModal, setShowAddBusinessModal] = useState(false);
  const [activationCode, setActivationCode] = useState('');
  const [activationError, setActivationError] = useState<string | null>(null);
  const [activationSuccess, setActivationSuccess] = useState<string | null>(null);
  const [isActivatingCode, setIsActivatingCode] = useState(false);

  // Dashboard License Key Activation State
  const [dashboardLicenseKey, setDashboardLicenseKey] = useState('');
  const [licenseKeyError, setLicenseKeyError] = useState<string | null>(null);
  const [licenseKeySuccess, setLicenseKeySuccess] = useState<string | null>(null);
  const [isActivatingDashboardKey, setIsActivatingDashboardKey] = useState(false);

  // Live Trial Countdown State
  const [trialTimeText, setTrialTimeText] = useState('Trial · 18h 42m remaining');

  // First-Time Sign-In Phone Number Prompt State
  const [showFirstTimePhoneModal, setShowFirstTimePhoneModal] = useState(false);
  const [firstTimePhoneInput, setFirstTimePhoneInput] = useState('');
  const [firstTimePhoneError, setFirstTimePhoneError] = useState<string | null>(null);
  const [isSavingFirstTimePhone, setIsSavingFirstTimePhone] = useState(false);

  // Dynamic Terminology based on Category from Places API / Business profile
  const terminology = getCatalogTerminology(activeBusiness?.category);
  const CatalogNavIcon = terminology.isFood ? UtensilsCrossed : BookOpen;

  const sidebarItems: Array<{ label: string; icon: LucideIcon; href: string; badge?: string }> = [
    { label: 'Dashboard', icon: Home, href: '/dashboard' },
    { label: 'Reviews', icon: Star, href: '/dashboard/reviews' },
    { label: 'Replies', icon: MessageSquare, href: '/dashboard/auto-reply' },
    { label: terminology.sidebarLabel, icon: CatalogNavIcon, href: '/dashboard/menu' },
    { label: 'QR Codes', icon: QrCode, href: '/dashboard/qr' },
    { label: 'Store', icon: Store, href: '/dashboard/store' },
    { label: 'Analytics', icon: BarChart2, href: '/dashboard/analytics' },
    { label: 'Customers', icon: Users, href: '/dashboard/customers' },
    { label: 'Settings', icon: Settings, href: '/dashboard/settings' },
  ];

  const mobileNavItems = [
    { label: 'Home', icon: Home, href: '/dashboard' },
    { label: 'Reviews', icon: Star, href: '/dashboard/reviews' },
    { label: 'QR', icon: QrCode, href: '/dashboard/qr' },
    { label: terminology.mobileNavLabel, icon: CatalogNavIcon, href: '/dashboard/menu' },
  ];

  useEffect(() => {
    // 1. Mandatory Auth Guard: Users MUST be logged in to view Dashboard
    if (!authService.isAuthenticated()) {
      router.replace('/login?redirect=/dashboard');
      return;
    }

    // Sync session user from Supabase (e.g. Google OAuth sign-in)
    authService.syncSessionUser().then((synced) => {
      const user = synced || authService.getCurrentUser();
      if (!user) {
        router.replace('/login?redirect=/dashboard');
        return;
      }

      // If user signed in without a phone number on profile, prompt them on first sign-in
      if (!user.phone || user.phone.trim() === '') {
        const dismissed = typeof window !== 'undefined' && sessionStorage.getItem('pixora_first_phone_dismissed');
        if (!dismissed) {
          setShowFirstTimePhoneModal(true);
        }
      }
    });

    const currentUser = authService.getCurrentUser();
    if (!currentUser) {
      router.replace('/login?redirect=/dashboard');
      return;
    }

    // 2. Clean up any anonymous orphan test businesses from previous unauthenticated runs
    businessService.cleanOrphanTestBusinesses(currentUser.id);

    // 3. Load strictly the businesses owned by this logged-in user
    businessService.getBusinessesForUser(currentUser.id).then((userBizs) => {
      setAllBusinesses(userBizs);

      if (userBizs.length > 0) {
        const slug = queryBiz || businessService.getActiveBusinessSlug();
        const matched = userBizs.find((b) => b.slug === slug) || userBizs[0];
        setActiveBusiness(matched);
        businessService.setActiveBusinessSlug(matched.slug);

        // Check if plan is already active (via Supabase or local storage key)
        const isLocallyActive = typeof window !== 'undefined' && (
          localStorage.getItem(`pixora_plan_active_${matched.id}`) === 'true' ||
          localStorage.getItem(`pixora_plan_active_${matched.businessId}`) === 'true' ||
          localStorage.getItem(`pixora_plan_active_${matched.slug}`) === 'true'
        );
        const isExpired = hasExpiredBusinessAccess(matched);
        const isPlanActive = !isExpired && (matched.planStatus === 'active' || isLocallyActive);

        if (isPlanActive) {
          matched.planStatus = 'active';
          setTrialTimeText('Active · Lifetime License Valid');
        } else if (matched.planStatus === 'draft') {
          setTrialTimeText('Free preview · not live yet');
        } else if (isExpired) {
          setTrialTimeText('Trial · Trial expired');
        } else {
          // Update trial timer
          const status = trialService.getRemainingTime(matched.trialExpiresAt);
          setTrialTimeText(`Trial · ${status.text}`);
        }
        setIsInitializing(false);

        // Fetch notifications from Admin Panel / system
        notificationService.getNotifications(matched.businessId || matched.id).then((notifs) => {
          setNotifications(notifs);
          setUnreadNotifCount(notifs.filter(n => !n.read).length);
        });
      } else {
        // Fallback auto-provision check via authoritative /api/user/businesses
        (async () => {
          try {
            const { getSupabaseBrowserClient } = await import('@/lib/supabase/client');
            const client = getSupabaseBrowserClient();
            const { data: { session } } = await client.auth.getSession();
            if (session?.access_token) {
              const res = await fetch('/api/user/businesses', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${session.access_token}`,
                },
              });
              if (res.ok) {
                const json = await res.json();
                if (json.success && Array.isArray(json.businesses) && json.businesses.length > 0) {
                  const b = json.businesses[0];
                  setAllBusinesses(json.businesses);
                  setActiveBusiness(b);
                  businessService.setActiveBusinessSlug(b.slug);
                   setTrialTimeText(
                     hasExpiredBusinessAccess(b) ? 'Trial · Trial expired' : 'Active · Lifetime License Valid',
                   );
                  setIsInitializing(false);
                  return;
                }
              }
            }
          } catch (e) {
            console.warn('Dashboard fallback provision error:', e);
          }
          setIsInitializing(false);
          setNoBusinessAttached(true);
        })();
      }
    });

  }, [queryBiz, router]);

  useEffect(() => {
    if (!activeBusiness) return;

    // Realtime notification listener
    const unsubscribeNotifs = notificationService.subscribeToNotifications(activeBusiness.businessId || activeBusiness.id, (newNotif: NotificationItem) => {
      setNotifications(prev => [newNotif, ...prev.filter(n => n.id !== newNotif.id)]);
      setUnreadNotifCount(prev => prev + 1);
    });

    // Dashboard activation event listener (e.g. key entered in modal)
    const handleActivatedEvent = () => {
              setTrialTimeText('Active · Lifetime License Valid');
      setActiveBusiness(prev => prev ? { ...prev, planStatus: 'active' } : null);
    };
    window.addEventListener('pixora:dashboard_activated', handleActivatedEvent);

    // Ticking interval every minute for trial accounts
    const interval = setInterval(() => {
      if (activeBusiness?.trialExpiresAt && activeBusiness.planStatus !== 'active') {
        const status = trialService.getRemainingTime(activeBusiness.trialExpiresAt);
        setTrialTimeText(`Trial · ${status.text}`);
      }
    }, 60000);

    return () => {
      clearInterval(interval);
      unsubscribeNotifs();
      window.removeEventListener('pixora:dashboard_activated', handleActivatedEvent);
    };
  }, [activeBusiness?.id, activeBusiness?.trialExpiresAt, activeBusiness?.planStatus]);

  const handleActivateDashboardLicense = async () => {
    const key = dashboardLicenseKey.trim().toUpperCase();
    if (!key) {
      setLicenseKeyError('Please enter your license key.');
      return;
    }
    const bizId = activeBusiness?.businessId || activeBusiness?.id || activeBusiness?.slug || await businessService.getActiveBusinessId();
    setIsActivatingDashboardKey(true);
    setLicenseKeyError(null);
    setLicenseKeySuccess(null);

    try {
      const res = await businessService.activateDashboardWithLicenseKey(bizId, key);
      if (!res.success) {
        setLicenseKeyError(res.message);
        return;
      }
      setLicenseKeySuccess(res.message);
       setTrialTimeText('Active · Lifetime License Valid');
      if (activeBusiness) {
        setActiveBusiness({
          ...activeBusiness,
          planStatus: 'active',
           trialExpiresAt: undefined,
        });
      }
      setTimeout(() => {
        setShowUpgradeModal(false);
        setDashboardLicenseKey('');
        setLicenseKeySuccess(null);
      }, 1600);
     } catch (err: unknown) {
      setLicenseKeyError(getErrorMessage(err, 'Activation failed. Please contact support.'));
    } finally {
      setIsActivatingDashboardKey(false);
    }
  };

  const handleActivateLicenseCode = async () => {
    const code = activationCode.trim().toUpperCase();
    if (!code) {
      setActivationError('Please enter an activation license key.');
      return;
    }
    setIsActivatingCode(true);
    setActivationError(null);

    try {
      const currentUser = authService.getCurrentUser();
      if (!currentUser) throw new Error('Please log in first.');

      // Validates outlet activation keys (e.g. PIXORA-OUTLET-2025 or any 6+ alphanumeric code)
      if (code.length < 6) {
        setActivationError('Invalid activation key. Must be at least 6 characters.');
        return;
      }

      // Unlock an additional business location slot
      businessService.activateAdditionalBusinessSlot(currentUser.id, 1);
      setActivationSuccess('✓ Additional shop account license activated! Redirecting to setup...');
      setTimeout(() => {
        setShowAddBusinessModal(false);
        router.push('/onboarding?mode=add_location');
      }, 1200);
     } catch (err: unknown) {
       setActivationError(getErrorMessage(err, 'Failed to activate key. Please contact support.'));
    } finally {
      setIsActivatingCode(false);
    }
  };

  const handleAddNewBusinessClick = async () => {
    setShowBizSwitcher(false);
    const currentUser = authService.getCurrentUser();
    if (!currentUser) {
      router.push('/login?redirect=/dashboard');
      return;
    }

    const check = await businessService.canUserAddBusiness(currentUser.id);
    if (!check.allowed) {
      setActivationError(null);
      setActivationSuccess(null);
      setActivationCode('');
      setShowAddBusinessModal(true);
    } else {
      router.push('/onboarding?mode=add_location');
    }
  };

  const handleSaveFirstTimePhone = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanDigits = firstTimePhoneInput.replace(/[^0-9]/g, '');
    if (cleanDigits.length < 10) {
      setFirstTimePhoneError('Please enter a valid 10-digit mobile number.');
      return;
    }

    const formattedPhone = cleanDigits.length === 10 ? `+91 ${cleanDigits}` : `+${cleanDigits}`;
    setIsSavingFirstTimePhone(true);
    setFirstTimePhoneError(null);

    try {
      const currentUser = authService.getCurrentUser();
      if (currentUser) {
        await authService.updateUserPhone(currentUser.id, formattedPhone);
      }

      if (activeBusiness) {
        const updatedBiz = await businessService.createOrUpdateBusiness({
          ...activeBusiness,
          phone: formattedPhone
        });
        if (updatedBiz) {
          setActiveBusiness(updatedBiz);
        }
      }

      setShowFirstTimePhoneModal(false);
     } catch (err: unknown) {
       setFirstTimePhoneError(getErrorMessage(err, 'Failed to save phone number. Please try again.'));
    } finally {
      setIsSavingFirstTimePhone(false);
    }
  };

  const handleDismissFirstTimePhone = () => {
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('pixora_first_phone_dismissed', 'true');
    }
    setShowFirstTimePhoneModal(false);
  };

  const handleLogout = async () => {
    if (noLogin && !window.confirm('You have not saved a login yet. If you log out now, you cannot open this preview again. Log out anyway?')) return;
    await authService.logout();
    router.push('/login');
  };

  const bizName = activeBusiness?.name || 'Your Business';
  const bizCategory = activeBusiness?.category || 'Pure Veg Restaurant';
  const bizSlug = activeBusiness?.slug || 'your-business';
  const { title, subtitle } = PageTitle(pathname, bizName);

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(w => w.charAt(0))
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'P';
  };

  if (isInitializing) {
    return (
      <div className="pxb pxp" style={{ alignItems: 'center', justifyContent: 'center' }} suppressHydrationWarning role="status" aria-label="Loading your dashboard">
        <i className="pxo-spin" aria-hidden="true" />
      </div>
    );
  }

  if (noBusinessAttached) {
    const currentUser = authService.getCurrentUser();
    return (
      <div className="pxb pxo" style={{ justifyContent: 'center' }}>
        <section className="pxo-form pxo-done" style={{ justifyContent: 'center' }}>
          <span className="pxo-ok"><Store className="h-7 w-7" /></span>
          <h1 className="pxo-h1" style={{ marginTop: 18 }}>Let&apos;s set up your business</h1>
          <p className="pxo-lead">
            {currentUser?.email ? <>No business is linked to <strong>{currentUser.email}</strong> yet. </> : null}
            Create your free preview in about a minute.
          </p>
          <div className="pxo-acts">
            <Link className="pxo-cta" href="/onboarding">
              <span>Create your free preview</span>
              <span className="pxb-chip"><ArrowRight className="h-4 w-4" /></span>
            </Link>
            <button type="button" className="pxo-2nd" onClick={handleLogout}>Use another account</button>
          </div>
        </section>
      </div>
    );
  }

  const isAccountExpired = hasExpiredBusinessAccess(activeBusiness);
  const isLocallyActive = !isAccountExpired && typeof window !== 'undefined' && activeBusiness && (
    localStorage.getItem(`pixora_plan_active_${activeBusiness.id}`) === 'true' ||
    localStorage.getItem(`pixora_plan_active_${activeBusiness.businessId}`) === 'true' ||
    localStorage.getItem(`pixora_plan_active_${activeBusiness.slug}`) === 'true'
  );
  const isAccountUpgraded = !isAccountExpired && (activeBusiness?.planStatus === 'active' || Boolean(isLocallyActive));
  const planState: 'live' | 'preview' | 'paused' = isAccountUpgraded ? 'live' : isAccountExpired ? 'paused' : 'preview';
  const planLabel = { live: 'Live', preview: 'Preview', paused: 'Paused' }[planState];
  const withBiz = (href: string) => (queryBiz ? `${href}?business=${queryBiz}` : href);
  const isOn = (href: string) => pathname === href || (href !== '/dashboard' && pathname.startsWith(href));
  const tabHrefs = new Set(mobileNavItems.map((item) => item.href));
  const moreItems = sidebarItems.filter((item) => !tabHrefs.has(item.href));
  const moreActive = moreItems.some((item) => isOn(item.href)) || isOn('/dashboard/support');

  const closePopovers = () => { setShowBizSwitcher(false); setShowUserMenu(false); setShowNotifications(false); };

  const renderBizButton = (className = '') => (
    <button
      type="button"
      className={cn('pxp-biz', className)}
      onClick={() => { const next = !showBizSwitcher; closePopovers(); setShowBizSwitcher(next); }}
      aria-label={`Switch business. Current business: ${bizName}`}
      aria-expanded={showBizSwitcher}
    >
      <span className="pxp-ava">
        {activeBusiness?.logo && !activeBusiness.logo.includes('unsplash') ? <img src={activeBusiness.logo} alt="" /> : getInitials(bizName)}
      </span>
      <span className="pxp-biz-t">
        <b>{bizName}</b>
        <span className="pxp-pill" data-s={planState}><i />{planLabel}</span>
      </span>
      <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
    </button>
  );

  const renderBizSwitcher = (alignLeft = false) => (
    <div className={cn('pxp-pop', alignLeft && 'pxp-pop-l')}>
      <div className="pxp-pop-h"><b>{bizName}</b><small>{bizCategory}</small></div>
      <div style={{ padding: '6px 0' }}>
        {allBusinesses.map((b) => (
          <button
            key={b.slug}
            type="button"
            className="pxp-pop-item"
            data-on={b.slug === bizSlug ? '1' : undefined}
            onClick={() => {
              setActiveBusiness(b);
              businessService.setActiveBusinessSlug(b.slug);
              setShowBizSwitcher(false);
              router.push(`/dashboard?business=${b.slug}`);
            }}
          >
            <Store />
            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.name}</span>
            {b.slug === bizSlug && <Check className="!text-emerald-700" />}
          </button>
        ))}
      </div>
      <button type="button" className="pxp-pop-item" onClick={handleAddNewBusinessClick}><PlusCircle />Add another business</button>
    </div>
  );

  return (
    <div className="pxb pxp" suppressHydrationWarning>
      {/* Desktop sidebar */}
      <aside className="pxp-side" aria-label="Client portal">
        <Link href={withBiz('/dashboard')} className="pxp-side-logo" aria-label="Pixora Funnel dashboard"><PixoraLogo size={30} /></Link>
        <div className="pxp-pop-wrap">
          {renderBizButton()}
          {showBizSwitcher && renderBizSwitcher(true)}
        </div>
        <nav aria-label="Client portal navigation">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={withBiz(item.href)} className="pxp-nav" data-on={isOn(item.href) ? '1' : undefined} aria-current={isOn(item.href) ? 'page' : undefined}>
                <Icon />
                <span>{item.label}</span>
                {item.badge && <small>{item.badge}</small>}
              </Link>
            );
          })}
        </nav>
        <div className="pxp-side-foot">
          <a href={`/f/${bizSlug}`} target="_blank" rel="noopener noreferrer" className="pxp-nav"><Eye /><span>View my page</span><ExternalLink className="!ml-auto !h-3.5 !w-3.5" /></a>
          <Link href={withBiz('/dashboard/support')} className="pxp-nav" data-on={isOn('/dashboard/support') ? '1' : undefined}><LifeBuoy /><span>Help &amp; support</span></Link>
        </div>
      </aside>

      <div className="pxp-main">
        {!isAccountUpgraded && (
          <div className="pxp-strip">
            <span>
              <i aria-hidden="true" />
              <b style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{activeBusiness?.planStatus === 'draft' ? 'Free preview' : trialTimeText}</b>
              <em>{activeBusiness?.planStatus === 'draft' ? 'Customers see “not live yet” until you go live.' : 'Activate your plan to keep your page live.'}</em>
            </span>
            <button type="button" onClick={() => setShowUpgradeModal(true)} aria-label="Go live: choose a plan">
              {activeBusiness?.planStatus === 'draft' ? 'Go live' : 'Activate'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <header className="pxp-top" aria-label="Client portal header">
          <div className="pxp-pop-wrap" style={{ minWidth: 0 }}>
            {renderBizButton('mobile')}
            {showBizSwitcher && <div className="pxp-mobile-only">{renderBizSwitcher(true)}</div>}
            <div className="pxp-title">
              <b>{title}</b>
              {subtitle && <small>{subtitle}</small>}
            </div>
          </div>

          <div className="pxp-acts">
            <a href={`/f/${bizSlug}`} target="_blank" rel="noopener noreferrer" className="pxp-ib" aria-label="Open my review page in a new tab" title="View my page"><Eye className="h-[18px] w-[18px]" /></a>

            <div className="pxp-pop-wrap">
              <button
                type="button"
                className="pxp-ib"
                onClick={() => { const next = !showNotifications; closePopovers(); setShowNotifications(next); }}
                aria-label={unreadNotifCount > 0 ? `Notifications, ${unreadNotifCount} unread` : 'Notifications'}
                aria-expanded={showNotifications}
              >
                <Bell className="h-[18px] w-[18px]" />
                {unreadNotifCount > 0 && <b>{unreadNotifCount > 9 ? '9+' : unreadNotifCount}</b>}
              </button>
              {showNotifications && (
                <div className="pxp-pop">
                  <div className="pxp-pop-h" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <b>Notifications</b>
                    {unreadNotifCount > 0 && (
                      <button
                        type="button"
                        className="pxo-link"
                        style={{ fontSize: 13 }}
                        onClick={async () => {
                          await notificationService.markAllAsRead(activeBusiness?.businessId || activeBusiness?.id);
                          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                          setUnreadNotifCount(0);
                        }}
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="pxp-notes">
                    {notifications.length === 0 ? (
                      <div className="pxp-empty"><Bell className="mx-auto mb-2 h-7 w-7 text-slate-300" />No notifications yet. Offers, review alerts and support replies show up here.</div>
                    ) : notifications.map((notif) => (
                      <div
                        key={notif.id}
                        className="pxp-note"
                        data-unread={!notif.read ? '1' : undefined}
                        role="button"
                        tabIndex={0}
                        onClick={async () => {
                          if (!notif.read) {
                            await notificationService.markAsRead(notif.id);
                            setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n)));
                            setUnreadNotifCount((prev) => Math.max(0, prev - 1));
                          }
                          if (notif.link) {
                            setShowNotifications(false);
                            router.push(notif.link);
                          }
                        }}
                      >
                        <i aria-hidden="true" />
                        <div style={{ minWidth: 0 }}>
                          <b>{notif.title}</b>
                          <p>{notif.message}</p>
                          <small>{new Date(notif.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="pxp-pop-wrap">
              <button
                type="button"
                className="pxp-ib"
                onClick={() => { const next = !showUserMenu; closePopovers(); setShowUserMenu(next); }}
                aria-label="Open account menu"
                aria-expanded={showUserMenu}
              >
                <UserIcon className="h-[18px] w-[18px]" />
              </button>
              {showUserMenu && (
                <div className="pxp-pop" style={{ width: 260 }}>
                  <div className="pxp-pop-h"><b>{authService.getCurrentUser()?.name || bizName}</b><small>{authService.getCurrentUser()?.email || ''}</small></div>
                  <div style={{ paddingTop: 6 }}>
                    <Link href={withBiz('/dashboard/settings')} className="pxp-pop-item" onClick={() => setShowUserMenu(false)}><Settings />Settings</Link>
                    <Link href={withBiz('/dashboard/support')} className="pxp-pop-item" onClick={() => setShowUserMenu(false)}><LifeBuoy />Help &amp; support</Link>
                    <a href={`/f/${bizSlug}`} target="_blank" rel="noopener noreferrer" className="pxp-pop-item" onClick={() => setShowUserMenu(false)}><Eye />View my page</a>
                    {!isAccountUpgraded && <button type="button" className="pxp-pop-item" onClick={() => { setShowUserMenu(false); setShowUpgradeModal(true); }}><Crown />Go live</button>}
                    <button type="button" className="pxp-pop-item danger" onClick={handleLogout}><LogOut />Log out</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="pxp-content" onClick={() => (showBizSwitcher || showUserMenu || showNotifications) && closePopovers()}>
          {isAccountExpired ? (
            <ExpiredDashboardGate businessName={bizName} onActivate={() => setShowUpgradeModal(true)} />
          ) : (
            <>
              <SaveLoginBanner />
              {children}
            </>
          )}
        </main>

        {/* Phone tab bar */}
        <nav className="pxp-tabs" aria-label="Client portal navigation">
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={withBiz(item.href)} className="pxp-tab" data-on={isOn(item.href) ? '1' : undefined} aria-current={isOn(item.href) ? 'page' : undefined}>
                <span><Icon /></span>
                {item.label}
              </Link>
            );
          })}
          <button type="button" className="pxp-tab" data-on={moreActive || showMobileNav ? '1' : undefined} onClick={() => setShowMobileNav(true)} aria-expanded={showMobileNav}>
            <span><LayoutGrid /></span>
            More
          </button>
        </nav>

        {showMobileNav && (
          <>
            <div className="pxp-sheet-bg" onClick={() => setShowMobileNav(false)} aria-hidden="true" />
            <div className="pxp-sheet" role="dialog" aria-modal="true" aria-label="More">
              <div className="pxp-grab" />
              <h3>More</h3>
              <div className="pxp-grid">
                {moreItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link key={item.href} href={withBiz(item.href)} className="pxp-tile" data-on={isOn(item.href) ? '1' : undefined} onClick={() => setShowMobileNav(false)}>
                      <Icon />
                      {item.label}
                      {item.badge && <small>{item.badge}</small>}
                    </Link>
                  );
                })}
                <Link href={withBiz('/dashboard/support')} className="pxp-tile" onClick={() => setShowMobileNav(false)}><LifeBuoy />Help</Link>
                <a href={`/f/${bizSlug}`} target="_blank" rel="noopener noreferrer" className="pxp-tile" onClick={() => setShowMobileNav(false)}><Eye />My page</a>
              </div>
              <div className="pxp-sheet-foot">
                {!isAccountUpgraded && (
                  <button type="button" className="pxo-cta" onClick={() => { setShowMobileNav(false); setShowUpgradeModal(true); }}>
                    <span>Go live</span>
                    <span className="pxb-chip"><ArrowRight className="h-4 w-4" /></span>
                  </button>
                )}
                <button type="button" className="pxo-2nd" onClick={handleLogout}><LogOut className="h-4 w-4" />Log out</button>
              </div>
            </div>
          </>
        )}

        <PwaInstallPrompt source="dashboard" businessName={bizName} />
      </div>

      {/* Upgrade / Active Plan Selection Modal */}
      {showUpgradeModal && !isAccountUpgraded && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl no-scrollbar sm:p-8" role="dialog" aria-modal="true" aria-labelledby="upgrade-plan-title">
            <button
              type="button"
              onClick={() => setShowUpgradeModal(false)}
              className={cn('absolute right-5 top-5 rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700', PORTAL_FOCUS_RING)}
              aria-label="Close plan options"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center mb-6">
              <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Crown className="w-6 h-6" />
              </div>
              <h3 id="upgrade-plan-title" className="text-xl font-bold text-slate-900 sm:text-2xl">
                 Choose Your Lifetime Active Plan
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-md mx-auto">
                Turn on the <strong>AI Auto Reply System</strong>, keep your branded QR funnel live, and accelerate 5-star Google reviews.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
               {/* Option 1: 2,599 Lifetime Software */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Plan 1 · Software</span>
                     <span className="text-[10px] font-bold text-slate-700 bg-slate-200 px-2 py-0.5 rounded">Lifetime access</span>
                  </div>
                  <div className="flex items-baseline gap-1.5 mb-1">
                    <span className="text-3xl font-extrabold text-slate-900">₹2,599</span>
                     <span className="text-xs text-slate-500 font-semibold">/ Lifetime</span>
                  </div>
                  <p className="text-xs font-semibold text-slate-600 mb-3">
                    Without NFC Card · Full Software Suite
                  </p>

                  <div className="text-xs text-slate-600 space-y-2 mb-5">
                    <div className="flex items-center gap-1.5 text-emerald-700 font-semibold">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Auto Reply System Activated</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Full QR Review Funnel Software</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                       <span>Lifetime Software License</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Scan Analytics & Digital Menu</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-400">
                      <span>✕ Without physical NFC card</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowUpgradeModal(false);
                    setGatewayPlan({
                       planId: 'lifetime_software',
                       planName: 'Lifetime Software',
                      amount: 2599,
                    });
                    setShowGatewayModal(true);
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md"
                >
                  <CreditCard className="w-3.5 h-3.5 text-blue-400" />
                   <span>Pay & Activate Lifetime Software (₹2,599)</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

               {/* Option 2: 2,999 Lifetime Software + NFC */}
              <div className="p-5 rounded-2xl bg-blue-50/70 border-2 border-blue-600 flex flex-col justify-between relative shadow-sm">
                <div className="absolute -top-3 right-4 bg-blue-600 text-white text-[10px] font-bold px-3 py-0.5 rounded-full uppercase tracking-wider">
                   Lifetime access · No account cap
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider">Plan 2 · Software + NFC</span>
                     <span className="text-[10px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded">Lifetime access</span>
                  </div>
                  <div className="flex items-baseline gap-1.5 mb-1">
                    <span className="text-3xl font-extrabold text-blue-900">₹2,999</span>
                     <span className="text-xs text-blue-700 font-bold">/ Lifetime</span>
                  </div>
                  <p className="text-xs font-semibold text-blue-700 mb-2">
                     Lifetime Software + NFC doorstep delivery
                  </p>

                  {/* NFC Review Card Mockup Image */}
                  <div className="relative w-full h-28 my-2 rounded-xl overflow-hidden border border-blue-200">
                    <Image
                      src="/products/nfc-review-card.jpg"
                      alt="NFC Review Card"
                      fill
                      className="object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent flex items-end p-2">
                      <span className="text-[10px] font-bold text-white flex items-center gap-1">
                        <Smartphone className="w-3 h-3 text-amber-300" />
                        <span>NFC Smart Tap Review Card Included</span>
                      </span>
                    </div>
                  </div>

                  <div className="text-xs text-slate-700 space-y-1.5 mb-4">
                    <div className="flex items-center gap-1.5 text-blue-950 font-bold">
                      <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                       <span>Lifetime Software Access · No account cap</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-blue-950 font-medium">
                      <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span>Custom NFC Review Card Included</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-emerald-700 font-semibold">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                       <span>Auto Reply System Activated for Life</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-700 font-medium">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                       <span>No renewal charges</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Free Express Doorstep Delivery</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowUpgradeModal(false);
                    setGatewayPlan({
                       planId: 'lifetime_software_nfc',
                       planName: 'Lifetime Software + NFC doorstep delivery',
                      amount: 2999,
                    });
                    setShowGatewayModal(true);
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                   <span>Pay & Activate Lifetime + NFC (₹2,999)</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Instant License Key Activation Container */}
            <div className="mb-5 p-4 sm:p-5 bg-gradient-to-r from-blue-50/80 via-indigo-50/60 to-purple-50/60 rounded-2xl border border-blue-200 shadow-2xs">
              <div className="flex items-center gap-2 mb-1.5">
                <Key className="w-4 h-4 text-amber-500 shrink-0" />
                <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                  Already Have an Activation License Key?
                </h4>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-600 mb-3 leading-relaxed">
                If the admin or sales team provided you with an activation license key, enter it below to activate your dashboard instantly.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={dashboardLicenseKey}
                  onChange={(e) => {
                    setDashboardLicenseKey(e.target.value);
                    setLicenseKeyError(null);
                  }}
                  placeholder="e.g. PX-XXXX-XXXX or PIXORA-..."
                  className="flex-1 px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono uppercase text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={handleActivateDashboardLicense}
                  disabled={isActivatingDashboardKey || !dashboardLicenseKey.trim()}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer shrink-0 flex items-center justify-center gap-1.5"
                >
                  {isActivatingDashboardKey ? 'Activating...' : 'Activate Dashboard Instantly'}
                </button>
              </div>

              {licenseKeyError && (
                <div className="mt-2.5 p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{licenseKeyError}</span>
                </div>
              )}

              {licenseKeySuccess && (
                <div className="mt-2.5 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                  <span>{licenseKeySuccess}</span>
                </div>
              )}
            </div>

            <div className="text-center pt-1">
              <button
                onClick={() => setShowUpgradeModal(false)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Continue Exploring 1-Day Trial
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Activate Additional Shop / Business Account Modal */}
      {showAddBusinessModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl no-scrollbar sm:p-8" role="dialog" aria-modal="true" aria-labelledby="add-business-title">
            <button
              type="button"
              onClick={() => {
                setShowAddBusinessModal(false);
                setActivationError(null);
                setActivationSuccess(null);
              }}
              className={cn('absolute right-5 top-5 rounded-full p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700', PORTAL_FOCUS_RING)}
              aria-label="Close add business dialog"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header */}
            <div className="text-center mb-5">
              <div className="w-13 h-13 mx-auto mb-3 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200 shadow-xs">
                <Store className="w-7 h-7 text-amber-600" />
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold mb-2">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                <span>1 Account = 1 Business Location</span>
              </div>
              <h3 id="add-business-title" className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl" style={{ fontFamily: 'var(--font-sans)' }}>
                Activate Additional Shop Account
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-1.5 max-w-sm mx-auto leading-relaxed">
                Your standard account includes 1 active business profile. To connect and manage another store or branch in this same dashboard, activate an additional shop license.
              </p>
            </div>

            {/* Why each business needs an independent profile */}
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 mb-5 space-y-2.5">
              <p className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                What each additional shop receives:
              </p>
              <div className="text-xs text-slate-600 space-y-1.5">
                <div className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span><strong>Dedicated QR Table Stands</strong> with independent review routing & Google Maps link</span>
                </div>
                <div className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span><strong>Separate AI Auto-Reply</strong> responses tailored specifically to this location</span>
                </div>
                <div className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span><strong>Unique Digital Catalog / Menu</strong> with outlet-specific pricing & WhatsApp orders</span>
                </div>
                <div className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span><strong>Single Dashboard Control:</strong> Switch between all your outlets with 1 click without re-logging in</span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-slate-500 block">Lifetime Plan per Shop</span>
                  <span className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider">No Monthly Recurring Fees</span>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-400 line-through mr-1.5 font-medium decoration-rose-500 decoration-1">
                    ₹5,999
                  </span>
                  <span className="text-2xl font-black text-slate-900">₹2,599</span>
                </div>
              </div>
            </div>

            {/* WhatsApp Purchase CTA */}
            <div className="space-y-3 mb-5">
              <a
                href={`https://wa.me/919257378047?text=${encodeURIComponent(`Hi Pixora! I would like to purchase an Additional Shop / Branch Account (₹2,599 Lifetime License) for my dashboard (${authService.getCurrentUser()?.email || 'my account'}). Please share the activation key.`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all cursor-pointer"
              >
                <span>Activate on WhatsApp (₹2,599)</span>
                <ExternalLink className="w-4 h-4" />
              </a>
              <p className="text-[11px] text-center text-slate-400">
                Instant delivery of activation license key on WhatsApp within 2 minutes.
              </p>
            </div>

            {/* License Key Activation Input */}
            <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <Key className="w-4 h-4 text-amber-500" />
                <span>Already have an Activation License Key?</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={activationCode}
                  onChange={(e) => {
                    setActivationCode(e.target.value);
                    setActivationError(null);
                  }}
                  placeholder="e.g. PIXORA-OUTLET-XXXX"
                  className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 font-mono uppercase focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={handleActivateLicenseCode}
                  disabled={isActivatingCode}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {isActivatingCode ? 'Verifying...' : 'Unlock Shop'}
                </button>
              </div>

              {activationError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{activationError}</span>
                </div>
              )}

              {activationSuccess && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                  <span>{activationSuccess}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Live Payment Gateway Modal */}
      <PaymentGatewayModal
        isOpen={showGatewayModal}
        onClose={() => setShowGatewayModal(false)}
        planId={gatewayPlan.planId}
        planName={gatewayPlan.planName}
        amount={gatewayPlan.amount}
        businessId={activeBusiness?.businessId || activeBusiness?.id || 'active'}
        businessName={bizName}
        onSuccess={() => {
          setActiveBusiness((prev) => (prev ? { ...prev, planStatus: 'active' } : null));
          setTrialTimeText('Active · Lifetime License Valid');
        }}
      />

      {/* First-Time Sign-In Phone Prompt Modal */}
      {showFirstTimePhoneModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
          <div className="relative w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-7" role="dialog" aria-modal="true" aria-labelledby="phone-setup-title">
            <button
              type="button"
              onClick={handleDismissFirstTimePhone}
              className={cn('absolute right-4 top-4 rounded-full p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700', PORTAL_FOCUS_RING)}
              aria-label="Close phone setup dialog"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center mb-5">
              <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200 shadow-xs">
                <Smartphone className="w-7 h-7 text-emerald-700" />
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-bold border border-emerald-200/70 mb-2">
                <Sparkles className="w-3 h-3 text-emerald-600" />
                <span>Account Setup</span>
              </span>
              <h3 id="phone-setup-title" className="text-xl font-bold tracking-tight text-slate-900">
                Enter Your Phone Number
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto leading-relaxed">
                Add your WhatsApp or mobile number to receive instant review notifications and connect your smart QR stand.
              </p>
            </div>

            <form onSubmit={handleSaveFirstTimePhone} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mobile / WhatsApp Number <span className="text-rose-500">*</span>
                </label>
                <div className="flex rounded-xl border border-slate-300 focus-within:border-emerald-700 focus-within:ring-2 focus-within:ring-emerald-700/20 overflow-hidden bg-slate-50">
                  <span className="inline-flex items-center px-3.5 bg-slate-100 border-r border-slate-300 text-xs font-bold text-slate-700 select-none">
                    +91
                  </span>
                  <input
                    type="tel"
                    autoFocus
                    value={firstTimePhoneInput}
                    onChange={(e) => {
                      setFirstTimePhoneInput(e.target.value);
                      if (firstTimePhoneError) setFirstTimePhoneError(null);
                    }}
                    placeholder="98765 43210"
                    maxLength={14}
                    className="flex-1 px-3.5 py-2.5 bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-hidden"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">Used for review alerts and business communication.</p>
              </div>

              {firstTimePhoneError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{firstTimePhoneError}</span>
                </div>
              )}

              <div className="space-y-2 pt-1">
                <button
                  type="submit"
                  disabled={isSavingFirstTimePhone || !firstTimePhoneInput.trim()}
                  className="w-full py-3 px-4 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer"
                >
                  {isSavingFirstTimePhone ? (
                    <span>Saving Phone Number...</span>
                  ) : (
                    <>
                      <span>Save &amp; Continue</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDismissFirstTimePhone}
                  className="w-full py-2 text-xs font-semibold text-slate-400 hover:text-slate-700 transition cursor-pointer"
                >
                  I&apos;ll do this later
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
