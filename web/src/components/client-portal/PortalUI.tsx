'use client';

import type { HTMLAttributes, ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Shared surface language for authenticated client portal screens. */
export const PORTAL_SURFACE =
  'rounded-[20px] border border-[#E6EBE5] bg-white';

export const PORTAL_FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00AD5C]/40 focus-visible:ring-offset-2';

interface PortalCardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

export function PortalCard({ className, interactive = false, ...props }: PortalCardProps) {
  return (
    <div
      className={cn(
        PORTAL_SURFACE,
        interactive && 'transition duration-200 hover:-translate-y-0.5 hover:border-[#00AD5C]',
        className,
      )}
      {...props}
    />
  );
}

interface PortalPageHeaderProps {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: ReactNode;
  className?: string;
}

export function PortalPageHeader({
  title,
  description,
  eyebrow,
  actions,
  className,
}: PortalPageHeaderProps) {
  return (
    <div className={cn('flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-[#008044]">
            {eyebrow}
          </p>
        )}
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.03em] text-[#0B0F0C] sm:text-[30px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-[14.5px] leading-relaxed text-[#4F5852]">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

interface PortalStatCardProps {
  icon: ReactNode;
  iconBackground: string;
  value: ReactNode;
  title: string;
  description?: string;
  trend?: ReactNode;
  className?: string;
}

export function PortalStatCard({
  icon,
  iconBackground,
  value,
  title,
  description,
  trend,
  className,
}: PortalStatCardProps) {
  return (
    <PortalCard className={cn('flex min-w-0 items-center gap-3 p-4 sm:gap-4 sm:p-5', className)}>
      <div className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]', iconBackground)}>
        {icon}
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="truncate text-[24px] font-semibold leading-none tracking-[-0.02em] text-[#0B0F0C]">{value}</span>
          {trend && (
            <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800">
              {trend}
            </span>
          )}
        </div>
        <p className="mt-1.5 line-clamp-2 text-[13.5px] font-medium leading-snug text-[#1D2420]">{title}</p>
        {description && <p className="mt-0.5 hidden truncate text-[12px] text-[#8A938D] sm:block">{description}</p>}
      </div>
    </PortalCard>
  );
}

interface PortalLoadingStateProps {
  label?: string;
  className?: string;
}

export function PortalLoadingState({ label = 'Loading workspace', className }: PortalLoadingStateProps) {
  return (
    <PortalCard className={cn('flex min-h-[280px] flex-col items-center justify-center gap-3 p-8 text-center', className)}>
      <i className="pxo-spin" aria-hidden="true" />
      <p className="text-[14.5px] font-medium text-[#1D2420]">{label}…</p>
    </PortalCard>
  );
}

interface PortalEmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function PortalEmptyState({ icon, title, description, action, className }: PortalEmptyStateProps) {
  return (
    <PortalCard className={cn('flex min-h-[240px] flex-col items-center justify-center p-8 text-center', className)}>
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-[18px] bg-[#F4FEE7] text-[#008044]">
        {icon}
      </div>
      <h2 className="text-[18px] font-semibold tracking-[-0.01em] text-[#0B0F0C]">{title}</h2>
      <p className="mt-1.5 max-w-md text-[14.5px] leading-relaxed text-[#4F5852]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </PortalCard>
  );
}

interface PortalErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
  className?: string;
}

export function PortalErrorState({
  title = 'We could not load this view',
  description = 'Refresh the data and try again. Your existing account settings are unchanged.',
  onRetry,
  className,
}: PortalErrorStateProps) {
  return (
    <PortalCard className={cn('flex min-h-[240px] flex-col items-center justify-center p-8 text-center', className)}>
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-[18px] bg-[#FFF1EE] text-[#B42318]">
        <AlertCircle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="text-[18px] font-semibold tracking-[-0.01em] text-[#0B0F0C]">{title}</h2>
      <p className="mt-1.5 max-w-md text-[14.5px] leading-relaxed text-[#4F5852]">{description}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className={cn(
            'mt-5 h-11 rounded-xl bg-black px-5 text-[14px] font-semibold text-white transition hover:bg-[#1D2420]',
            PORTAL_FOCUS_RING,
          )}
        >
          Try again
        </button>
      )}
    </PortalCard>
  );
}
