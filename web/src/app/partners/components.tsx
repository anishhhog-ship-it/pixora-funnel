'use client';

import { shortDate } from '@/lib/partnerClient';

export function StatusChip({ status, holdUntil }: { status: string; holdUntil?: string | null }) {
  const styles: Record<string, string> = {
    pending: 'bg-[#FFF4DB] text-[#8A5A00]',
    on_hold: 'bg-[#FFF4DB] text-[#8A5A00]',
    disputed: 'bg-rose-50 text-rose-700',
    approved: 'bg-[#F4FEE7] text-[#00763F]',
    paid: 'bg-[#E5F5EF] text-[#155E4B]',
    reversed: 'bg-[#F1F3EF] text-[#5E625F]',
  };
  const label = status === 'pending' && holdUntil ? `Hold to ${shortDate(holdUntil)}` : status.replace('_', ' ');
  return <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-bold capitalize ${styles[status] || 'bg-[#F1F3EF] text-[#5E625F]'}`}>{label}</span>;
}

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: React.ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-2.5 px-[18px] pb-1.5 pt-[18px]">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-[13px] text-[#5E625F]">{subtitle}</p>}
      </div>
      {right}
    </header>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{message}</p>;
}

export const inputClass = 'h-12 w-full rounded-xl border border-[#DEE3DA] bg-white px-3 text-[15px] text-[#0D0F0E] outline-none focus:border-[#008044] focus:ring-4 focus:ring-[#DBEFD2]';
