'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRightLeft, BarChart3, CalendarCheck, CreditCard, Crown, ExternalLink, LayoutDashboard, Layers, Palette,
  QrCode, Settings, ShieldCheck, Sparkles, UserCheck, Users, Users2,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import StaffShell from '@/components/staff/StaffShell';
import type { StaffNavGroup, StaffNavItem } from '@/components/staff/StaffShell';
import { COMPANY } from '@/config/company';

interface StaffUser {
  role: 'salesperson' | 'sales_manager' | 'admin';
  fullName: string;
  email: string;
  staffId: string;
  isSuperAdmin?: boolean;
}

const ROLE_LABEL: Record<StaffUser['role'], string> = { admin: 'Admin', sales_manager: 'Sales manager', salesperson: 'Sales executive' };

export default function SalesLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<StaffUser | null>(null);

  useEffect(() => {
    async function checkSalesAuth() {
      try {
        let session = (await supabase.auth.getSession()).data.session;
        if (!session || (session.expires_at && session.expires_at * 1000 < Date.now() + 60000)) {
          const refreshed = await supabase.auth.refreshSession();
          if (refreshed.data.session) session = refreshed.data.session;
        }
        if (!session) {
          router.replace('/login?redirect=/sales');
          return;
        }

        // Role comes from the database-backed staff record, never from user_metadata.
        const meRes = await fetch('/api/sales/me', { headers: { Authorization: `Bearer ${session.access_token}` } });
        if (meRes.status === 401 || meRes.status === 403) {
          router.replace('/dashboard');
          return;
        }
        const meData = await meRes.json();
        if (!meData.success || !meData.staff) {
          router.replace('/dashboard');
          return;
        }
        setCurrentUser(meData.staff);
      } catch (e) {
        console.warn('Sales auth check error:', e);
      } finally {
        setLoading(false);
      }
    }
    checkSalesAuth();
  }, [router]);

  if (loading) {
    return (
      <div className="pxb flex h-screen items-center justify-center bg-[#F6F8F5]">
        <i className="pxo-spin" aria-label="Loading sales portal" />
      </div>
    );
  }
  if (!currentUser) {
    return (
      <div className="pxb flex h-screen flex-col items-center justify-center gap-4 bg-[#F6F8F5] p-6 text-center">
        <p className="text-[16px] font-medium text-[#0B0F0C]">We could not open the sales portal.</p>
        <button type="button" onClick={() => window.location.reload()} className="h-11 rounded-xl bg-black px-5 text-[14px] font-semibold text-white">Try again</button>
      </div>
    );
  }

  const canManage = currentUser.role === 'admin' || currentUser.role === 'sales_manager';
  const groups: StaffNavGroup[] = [
    {
      title: 'Selling',
      items: [
        { href: '/sales', label: 'Today', icon: LayoutDashboard, exact: true },
        { href: '/sales/leads', label: 'Leads', icon: Users2 },
        { href: '/sales/tasks', label: 'Follow-ups', icon: CalendarCheck },
        { href: '/sales/demo-builder', label: 'Demo builder', icon: Sparkles },
        { href: '/sales/demos', label: 'My demos', icon: Layers },
        { href: '/sales/conversions', label: 'Close a sale', icon: ArrowRightLeft },
      ],
    },
    {
      title: 'Customers',
      items: [
        { href: '/sales/customers', label: 'Customers', icon: Users },
        { href: '/sales/orders', label: 'Orders & payments', icon: CreditCard },
        { href: '/sales/nfc', label: 'NFC & QR', icon: QrCode },
      ],
    },
    {
      title: 'Team',
      items: [
        { href: '/sales/analytics', label: 'Reports', icon: BarChart3 },
        ...(canManage ? [{ href: '/sales/team', label: 'Team', icon: UserCheck }] : []),
        { href: '/sales/templates', label: 'Templates', icon: Palette },
        { href: '/sales/settings', label: 'Settings', icon: Settings },
      ],
    },
  ];
  const tabs: StaffNavItem[] = [
    { href: '/sales', label: 'Today', icon: LayoutDashboard, exact: true },
    { href: '/sales/leads', label: 'Leads', icon: Users2 },
    { href: '/sales/demo-builder', label: 'Demo', icon: Sparkles },
    { href: '/sales/tasks', label: 'Follow-ups', icon: CalendarCheck },
  ];
  const links: StaffNavItem[] = [
    ...(currentUser.role === 'admin' ? [{ href: '/admin', label: 'Admin console', icon: ShieldCheck }] : []),
    { href: '/', label: 'Open website', icon: ExternalLink },
  ];

  const signOut = async () => {
    await supabase.auth.signOut();
    router.replace('/login');
  };

  return (
    <StaffShell
      portal="Sales"
      homeHref="/sales"
      groups={groups}
      tabs={tabs}
      links={links}
      identity={{ name: currentUser.fullName || currentUser.email, detail: ROLE_LABEL[currentUser.role] }}
      searchPlaceholder="Search leads by name, phone or city"
      onSearch={(value) => router.push(`/sales/leads?search=${encodeURIComponent(value)}`)}
      onSignOut={signOut}
      sideNote={(
        <div className="pxs-note">
          <Crown className="h-4 w-4 text-[#CEF993]" />
          <span><b>Lifetime plans</b>₹{COMPANY.prices.software.toLocaleString('en-IN')} software · ₹{COMPANY.prices.softwareWithNfc.toLocaleString('en-IN')} with NFC. One-time payment.</span>
        </div>
      )}
    >
      {children}
    </StaffShell>
  );
}
