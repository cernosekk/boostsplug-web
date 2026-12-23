const eurFormatter = new Intl.NumberFormat('en-IE', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const numberFormatter = new Intl.NumberFormat('en-US');

export function money(cents: number): string {
  return eurFormatter.format((cents ?? 0) / 100);
}

export function moneySigned(cents: number): string {
  const value = (cents ?? 0) / 100;
  return `${value < 0 ? '−' : ''}${eurFormatter.format(Math.abs(value))}`;
}

export function moneyAxis(cents: number): string {
  const value = (cents ?? 0) / 100;
  if (value === 0) return '€0';
  if (value >= 1000) {
    const k = value / 1000;
    return `€${k >= 10 ? k.toFixed(0) : k.toFixed(1)}k`;
  }
  return `€${Number.isInteger(value) ? value : value.toFixed(0)}`;
}

export function formatNumber(value: number): string {
  return numberFormatter.format(value ?? 0);
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${formatNumber(count)} ${count === 1 ? singular : plural}`;
}

const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
});

const shortDateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

const weekdayDateFormatter = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : dateFormatter.format(date);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : dateTimeFormatter.format(date);
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : shortDateFormatter.format(date);
}

export function formatDayKey(dayKey: string): string {
  const date = new Date(`${dayKey}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? dayKey : weekdayDateFormatter.format(date);
}

export function formatLongDayKey(dayKey: string): string {
  const date = new Date(`${dayKey}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? dayKey : dateFormatter.format(date);
}

/** Relative age label: "just now", "1 min ago", "2 hours ago", "1 day ago", … */
export function formatRelativeTime(iso: string, now: number = Date.now()): string {
  const date = new Date(iso);
  const time = date.getTime();
  if (Number.isNaN(time)) return '—';
  const diff = Math.max(0, now - time);
  const minute = 60_000;
  const hour = 3_600_000;
  const day = 86_400_000;
  if (diff < minute) return 'just now';
  if (diff < hour) return `${Math.floor(diff / minute)} min ago`;
  if (diff < day) {
    const hours = Math.floor(diff / hour);
    return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  }
  const days = Math.floor(diff / day);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} month${months === 1 ? '' : 's'} ago`;
  const years = Math.floor(months / 12);
  return `${years} year${years === 1 ? '' : 's'} ago`;
}

export function initials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ''}${words[words.length - 1]![0] ?? ''}`.toUpperCase();
}

export type PriceParseResult = { ok: true; value: number } | { ok: false; error: string };

/** Converts a human-entered price ("14.99" or "14,99") into integer cents. */
export function parsePriceInput(raw: string): PriceParseResult {
  const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!normalized) return { ok: false, error: 'Enter a price.' };
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return { ok: false, error: 'Enter a valid price with at most 2 decimals (e.g. 14.99).' };
  }
  const [whole = '0', fraction = ''] = normalized.split('.');
  const cents = Number(whole) * 100 + Number((fraction + '00').slice(0, 2));
  if (!Number.isSafeInteger(cents) || cents > 100_000_000) {
    return { ok: false, error: 'Price is too high.' };
  }
  return { ok: true, value: cents };
}

export function centsToInput(cents: number): string {
  const whole = Math.floor(cents / 100);
  const fraction = String(cents % 100).padStart(2, '0');
  return `${whole}.${fraction}`;
}

export function paymentLabel(method: string): string {
  const labels: Record<string, string> = {
    cards: 'Cards',
    card: 'Cards',
    paypal: 'PayPal',
    crypto: 'Crypto',
    bank: 'Bank transfer',
    manual: 'Manual',
    webhook: 'Webhook',
    stripe: 'Stripe',
    revolut: 'Revolut',
    applepay: 'Apple Pay',
    googlepay: 'Google Pay',
    btc: 'Bitcoin',
    eth: 'Ethereum',
    usdt: 'USDT',
    tether: 'Tether',
  };
  return labels[method] ?? method.charAt(0).toUpperCase() + method.slice(1);
}

export function saleLabel(saleType: string, durationDays: number | null): string {
  if (saleType === 'subscription') {
    return durationDays ? `Subscription · ${durationDays}d` : 'Subscription';
  }
  return durationDays ? `One-time · ${durationDays}d` : 'One-time';
}

export function fulfillmentLabel(type: string): string {
  const labels: Record<string, string> = {
    stock: 'Stock pool',
    license: 'License key',
    webhook: 'Webhook',
  };
  return labels[type] ?? type;
}

export function itemSummary(items: { productName: string; quantity: number }[]): string {
  if (items.length === 0) return '—';
  const first = items[0]!;
  const label = `${first.productName}${first.quantity > 1 ? ` ×${first.quantity}` : ''}`;
  return items.length > 1 ? `${label} +${items.length - 1} more` : label;
}
