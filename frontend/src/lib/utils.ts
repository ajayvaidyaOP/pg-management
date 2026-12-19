import { clsx } from 'clsx';
export const cn = (...inputs: Parameters<typeof clsx>) => clsx(inputs);
export const money = (value: number, compact = false) => {
  const amount = value || 0;
  return compact
    ? `₹${amount >= 100000 ? `${(amount / 100000).toFixed(2)}L` : amount >= 1000 ? `${(amount / 1000).toFixed(1)}k` : amount.toLocaleString('en-IN')}`
    : new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0,
      }).format(amount);
};
export const billingMoney = (value: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 }).format(value || 0);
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
export const notificationTime = (value?: string) => {
  if (!value) return '';
  return /^\d{4}-\d{2}-\d{2}T/.test(value) ? dateTime(value) : value;
};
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
export const today = (value = new Date()) => { const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value); return `${parts.find(p => p.type === 'year')?.value}-${parts.find(p => p.type === 'month')?.value}-${parts.find(p => p.type === 'day')?.value}`; };
export const csrfCookieToken = (cookies: string) => cookies.split(';').map(c => c.trim()).find(c => c.startsWith('XSRF-TOKEN='))?.slice('XSRF-TOKEN='.length);
export const whatsappUrl = (phone?: string) => {
  if (!phone) return undefined;
  let digits = phone.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) digits = '91' + digits;
  return digits.length >= 10 && digits.length <= 15 ? `https://wa.me/${digits}` : undefined;
};
export const csvText = (rows: object[]): string => {
  const keys = [
    ...new Set(rows.flatMap((r) => Object.keys(r as Record<string, unknown>))),
  ];
  const escape = (v: unknown) => {
    const value = String(v ?? '');
    const safe =
      typeof v === 'string' && /^[=+@-]/.test(value) ? `'${value}` : value;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  return [
    keys.map(escape).join(','),
    ...rows.map((r) =>
      keys.map((k) => escape((r as Record<string, unknown>)[k])).join(','),
    ),
  ].join('\n');
};
export function exportCsv(name: string, rows: object[]): boolean {
  if (!rows.length) return false;
  const text = csvText(rows);
  const url = URL.createObjectURL(
    new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8;' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
