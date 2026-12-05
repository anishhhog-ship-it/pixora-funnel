'use client';

import dynamic from 'next/dynamic';

const DashboardContent = dynamic(() => import('./DashboardContent'), {
  ssr: false,
  loading: () => (
    <div className="pxb pxp" style={{ alignItems: 'center', justifyContent: 'center' }} suppressHydrationWarning role="status" aria-label="Loading your dashboard">
      <i className="pxo-spin" aria-hidden="true" />
    </div>
  ),
});

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <DashboardContent>{children}</DashboardContent>;
}
