import { createContext, PropsWithChildren, useContext, useMemo, useState } from 'react';
import type { RangeKey } from '@/lib/types';

export const RANGES: { key: RangeKey; label: string; long: string }[] = [
  { key: 'today', label: 'Today', long: 'Today' },
  { key: 'yesterday', label: 'Yesterday', long: 'Yesterday' },
  { key: '7d', label: '7 days', long: 'Last 7 days' },
  { key: '30d', label: '30 days', long: 'Last 30 days' },
  { key: '90d', label: '90 days', long: 'Last 90 days' },
  { key: '365d', label: '1 year', long: 'Last 12 months' },
];

const Ctx = createContext<{ range: RangeKey; setRange: (r: RangeKey) => void } | null>(null);

export function RangeProvider({ children }: PropsWithChildren) {
  const [range, setRange] = useState<RangeKey>('30d');
  const value = useMemo(() => ({ range, setRange }), [range]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRange() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useRange must be used inside RangeProvider');
  return v;
}

export const rangeLabel = (key: RangeKey) => RANGES.find((r) => r.key === key)?.long || 'Last 30 days';
