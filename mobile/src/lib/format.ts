const rm = new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "RM 1,234.50"; negative values as "−RM 1,234.50". */
export function money(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return 'RM —';
  return `${n < 0 ? '−' : ''}RM ${rm.format(Math.abs(n))}`;
}

/** Compact amount for chart labels: RM 12.3k, RM 1.2m. */
export function moneyShort(value: number): string {
  const a = Math.abs(value);
  const s = a >= 1e6 ? `${(a / 1e6).toFixed(1)}m` : a >= 1e3 ? `${(a / 1e3).toFixed(1)}k` : a.toFixed(0);
  return `${value < 0 ? '−' : ''}RM ${s}`;
}

export function shortDate(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return d.toLocaleDateString('en-MY', { day: 'numeric', month: 'short' });
}

export function dateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('en-MY', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

/** Local date as YYYY-MM-DD (not UTC). */
export function isoDay(d = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function isoDayFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return isoDay(d);
}

/** A real calendar date in YYYY-MM-DD form. */
export function isValidIsoDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const d = new Date(`${text}T00:00:00`);
  return !Number.isNaN(d.getTime()) && isoDay(d) === text;
}

/** Parse a money input: digits with an optional 2-decimal part; null if invalid. */
export function parseAmount(text: string): number | null {
  const t = text.replace(/[,\s]/g, '').replace(/^RM/i, '');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n > 0 ? n : null;
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}
