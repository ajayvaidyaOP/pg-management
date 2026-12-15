import { clsx } from 'clsx';
export const cn = (...inputs: Parameters<typeof clsx>) => clsx(inputs);
export const money = (value: number, compact = false) =>
  compact
    ? `₹${value >= 100000 ? `${(value / 100000).toFixed(2)}L` : value >= 1000 ? `${(value / 1000).toFixed(1)}k` : value.toLocaleString('en-IN')}`
    : new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0,
      }).format(value || 0);
export const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase();
export const shortDate = (date?: string) =>
  date
    ? new Date(
        date.includes('T') ? date : date + 'T12:00:00',
      ).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—';
export const dateTime = (date?: string) =>
  date
    ? new Date(date).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
      })
    : '—';
export const errorMessage = (e: unknown) => {
  const x = e as {
    response?: { data?: { message?: string } };
    message?: string;
  };
  return (
    x?.response?.data?.message ||
    x?.message ||
    'Something went wrong. Please try again.'
  );
};
export const today = () => new Date().toISOString().slice(0, 10);
export function exportCsv(name: string, rows: object[]) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const escape = (v: unknown) => {
    const value = String(v ?? '');
    const safe =
      typeof v === 'string' && /^[=+@-]/.test(value) ? `'${value}` : value;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  const text = [
    keys.map(escape).join(','),
    ...rows.map((r) =>
      keys.map((k) => escape((r as Record<string, unknown>)[k])).join(','),
    ),
  ].join('\n');
  const url = URL.createObjectURL(
    new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8;' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
