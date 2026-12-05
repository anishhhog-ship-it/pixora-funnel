'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity, BarChart2, Bell, Building2, Clock, CreditCard, Crown, ExternalLink, FileText, Handshake, Hash,
  ImageIcon, Key, Layout, MessageSquare, Package, QrCode, Settings, ShieldCheck, ShoppingBag, Star, TrendingUp, Users, UsersRound,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { verifyAdminAccess } from '@/services/adminService';
import StaffShell from '@/components/staff/StaffShell';
import type { StaffNavGroup, StaffNavItem } from '@/components/staff/StaffShell';

const GROUPS: StaffNavGroup[] = [
  {
    title: 'Overview',
    items: [
      { href: '/admin', label: 'Overview', icon: BarChart2, exact: true },
      { href: '/admin/analytics', label: 'Analytics', icon: Activity },
    ],
  },
  {
    title: 'Customers',
    items: [
      { href: '/admin/customers', label: 'Customers', icon: Users },
      { href: '/admin/businesses', label: 'Businesses', icon: Building2 },
      { href: '/admin/activations', label: 'Activations', icon: Key },
      { href: '/admin/trials', label: 'Trials', icon: Clock },
      { href: '/admin/support', label: 'Support', icon: MessageSquare },
      { href: '/admin/notifications', label: 'Notifications', icon: Bell },
    ],
  },
  {
    title: 'Money',
    items: [
      { href: '/admin/payments', label: 'Payments', icon: CreditCard },
      { href: '/admin/orders', label: 'Orders', icon: ShoppingBag },
      { href: '/admin/products', label: 'Products', icon: Package },
      { href: '/admin/agencies', label: 'Partners', icon: Handshake },
    ],
  },
  {
    title: 'Sales',
    items: [
      { href: '/sales', label: 'Sales portal', icon: TrendingUp, exact: true },
      { href: '/sales/team', label: 'Sales team', icon: UsersRound },
    ],
  },
  {
    title: 'Product',
    items: [
      { href: '/admin/plans', label: 'Plans', icon: Crown },
      { href: '/admin/modules', label: 'Features', icon: Layout },
      { href: '/admin/reviews', label: 'Review library', icon: Star },
      { href: '/admin/google-integrations', label: 'Google links', icon: Star },
      { href: '/admin/qr-codes', label: 'QR codes', icon: QrCode },
      { href: '/admin/category-visuals', label: 'Category images', icon: ImageIcon },
      { href: '/admin/public-numbers', label: 'Home page numbers', icon: Hash },
    ],
  },
  {
    title: 'System',
    items: [
      { href: '/admin/system-health', label: 'System health', icon: ShieldCheck },
      { href: '/admin/audit-logs', label: 'Audit log', icon: FileText },
      { href: '/admin/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const TABS: StaffNavItem[] = [
  { href: '/admin', label: 'Overview', icon: BarChart2, exact: true },
  { href: '/admin/customers', label: 'Customers', icon: Users },
  { href: '/admin/payments', label: 'Payments', icon: CreditCard },
  { href: '/admin/support', label: 'Support', icon: MessageSquare },
];

const LINKS: StaffNavItem[] = [
  { href: '/dashboard', label: 'Open client portal', icon: ExternalLink },
];

const ROLE_LABEL: Record<string, string> = { super_admin: 'Super admin', support_agent: 'Support agent' };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [identity, setIdentity] = useState({ name: 'Admin', detail: 'Admin' });

  useEffect(() => {
    async function checkAuth() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          router.replace('/login?redirect=/admin');
          return;
        }
        const access = await verifyAdminAccess(session.access_token);
        if (!access.isAdmin) {
          router.replace('/dashboard');
          return;
        }
        setIdentity({ name: access.email || 'Admin', detail: ROLE_LABEL[access.role || ''] || 'Admin' });
        setIsAdmin(true);
      } catch (error) {
        console.error('Admin authentication check failed', error);
        router.replace('/login?redirect=/admin');
      } finally {
        setLoading(false);
      }
    }
    checkAuth();
  }, [router]);

  if (loading) {
    return <div className="pxb flex h-screen items-center justify-center bg-[#F6F8F5]"><i className="pxo-spin" aria-label="Loading" /></div>;
  }
  if (!isAdmin) return null;

  const search = (value: string) => {
    const target = /order|pxo/i.test(value) ? '/admin/orders' : /business|store|company|shop/i.test(value) ? '/admin/businesses' : '/admin/customers';
    router.push(`${target}?search=${encodeURIComponent(value)}`);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    router.replace('/login');
  };

  return (
    <StaffShell
      portal="Admin"
      homeHref="/admin"
      groups={GROUPS}
      tabs={TABS}
      links={LINKS}
      identity={identity}
      searchPlaceholder="Search customers, businesses, orders"
      onSearch={search}
      onSignOut={signOut}
    >
      {children}
    </StaffShell>
  );
}
