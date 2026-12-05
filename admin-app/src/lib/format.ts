/** ₹2,599 or ₹1.2L / ₹3.4Cr when short. */
export function inr(value: number | null | undefined, opts: { short?: boolean; sign?: boolean } = {}): string {
  const n = Number(value || 0);
  const neg = n < 0;
  const abs = Math.abs(n);
  let body: string;
  if (opts.short && abs >= 10_000_000) body = `${trim(abs / 10_000_000)}Cr`;
  else if (opts.short && abs >= 100_000) body = `${trim(abs / 100_000)}L`;
  else if (opts.short && abs >= 10_000) body = `${trim(abs / 1000)}K`;
  else body = Math.round(abs).toLocaleString('en-IN');
  const sign = neg ? '−' : opts.sign && n > 0 ? '+' : '';
  return `${sign}₹${body}`;
}

function trim(n: number): string {
  return n >= 100 ? Math.round(n).toString() : n.toFixed(1).replace(/\.0$/, '');
}

export function num(value: number | null | undefined): string {
  return Math.round(Number(value || 0)).toLocaleString('en-IN');
}

export function pct(part: number, whole: number): string {
  if (!whole) return '—';
  const v = (part / whole) * 100;
  return `${v >= 10 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, '')}%`;
}

export function ago(iso: string | null | undefined): string {
  if (!iso) return '';
  const diff = Date.now() - Date.parse(iso);
  if (!Number.isFinite(diff)) return '';
  const m = Math.round(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return d === 1 ? 'yesterday' : `${d} days ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function dayLabel(day: string): string {
  const d = new Date(`${day}T00:00:00`);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export function initials(name: string | null | undefined): string {
  const parts = (name || '?').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '?') + (parts[1]?.[0] || '')).toUpperCase();
}
