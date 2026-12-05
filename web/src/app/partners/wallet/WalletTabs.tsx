'use client';

import Link from 'next/link';

export default function WalletTabs({ active }: { active: 'commission' | 'ad-fund' }) {
  const tab = (key: 'commission' | 'ad-fund', href: string, label: string) => (
    <Link href={href} role="tab" aria-selected={active === key}
      className={`flex h-10 items-center justify-center rounded-[11px] text-[13.5px] ${active === key ? 'bg-white font-bold text-[#0D0F0E] shadow-sm' : 'font-semibold text-[#5E625F]'}`}>
      {label}
    </Link>
  );
  return (
    <header className="flex flex-col gap-3 px-[18px] pb-2 pt-[18px]">
      <h1 className="text-2xl font-semibold tracking-tight">Wallets</h1>
      <div role="tablist" aria-label="Wallet" className="grid grid-cols-2 rounded-[14px] bg-[#EDF0EA] p-1">
        {tab('commission', '/partners/wallet', 'Commission')}
        {tab('ad-fund', '/partners/wallet/ad-fund', 'Ad fund')}
      </div>
    </header>
  );
}
