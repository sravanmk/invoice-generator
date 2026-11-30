import type { Discount, LineItem } from '../types';

/**
 * Round to 2 decimal places, half away from zero, without the classic
 * binary floating point surprises (e.g. 1.005 -> 1.01, not 1.00).
 */
export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  const scaled = Number((Math.abs(value) * 100).toPrecision(15));
  const rounded = (sign * Math.round(scaled)) / 100;
  return rounded === 0 ? 0 : rounded; // normalise -0
}

function num(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

/** Net amount of a single line (quantity x unit price), before discount and tax. */
export function lineNet(item: Pick<LineItem, 'quantity' | 'unitPrice'>): number {
  return round2(num(item.quantity) * num(item.unitPrice));
}

export interface LineBreakdown {
  id: string;
  net: number;
  /** Net amount after its share of the invoice discount. */
  taxable: number;
  tax: number;
}

export interface Totals {
  lines: LineBreakdown[];
  subtotal: number;
  discount: number;
  taxableTotal: number;
  tax: number;
  total: number;
}

/** Discount amount for a given subtotal, clamped to [0, subtotal]. */
export function discountAmount(subtotal: number, discount: Discount): number {
  if (subtotal <= 0) return 0;
  const value = Math.max(0, num(discount.value));
  const raw = discount.type === 'percent' ? (subtotal * Math.min(value, 100)) / 100 : value;
  return round2(Math.min(raw, subtotal));
}

/**
 * Compute invoice totals.
 *
 * The discount is applied before tax and is spread across lines in
 * proportion to their net amount, so each line is taxed on its discounted
 * value at its own rate. Line tax is rounded per line, then summed.
 */
export function calculateTotals(items: LineItem[], discount: Discount): Totals {
  const nets = items.map((item) => lineNet(item));
  const subtotal = round2(nets.reduce((sum, n) => sum + n, 0));
  const disc = discountAmount(subtotal, discount);
  const factor = subtotal > 0 ? (subtotal - disc) / subtotal : 0;

  const lines: LineBreakdown[] = items.map((item, i) => {
    const net = nets[i];
    const taxable = round2(net * factor);
    const rate = Math.max(0, num(item.taxRate));
    const tax = round2((net * factor * rate) / 100);
    return { id: item.id, net, taxable, tax };
  });

  const tax = round2(lines.reduce((sum, l) => sum + l.tax, 0));
  const taxableTotal = round2(subtotal - disc);
  const total = round2(taxableTotal + tax);
  return { lines, subtotal, discount: disc, taxableTotal, tax, total };
}

export const CURRENCIES = [
  'USD', 'EUR', 'GBP', 'INR', 'JPY', 'CAD', 'AUD', 'NZD', 'CHF', 'SGD', 'SEK', 'ZAR',
] as const;

const formatterCache = new Map<string, Intl.NumberFormat>();

function formatter(currency: string, locale: string, display: 'symbol' | 'code'): Intl.NumberFormat {
  const key = `${locale}|${currency}|${display}`;
  let f = formatterCache.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: display });
    } catch {
      f = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', currencyDisplay: display });
    }
    formatterCache.set(key, f);
  }
  return f;
}

/** Format an amount as currency, e.g. formatMoney(1234.5, 'USD') -> "$1,234.50". */
export function formatMoney(amount: number, currency: string, locale = 'en-US'): string {
  return formatter(currency, locale, 'symbol').format(num(amount));
}

/**
 * Like formatMoney, but guaranteed to only use characters the built-in PDF
 * fonts can draw (Latin-1). Falls back to the ISO code, e.g. "INR 1,000.00".
 */
export function formatMoneyForPdf(amount: number, currency: string, locale = 'en-US'): string {
  const text = formatMoney(amount, currency, locale).replace(/[  ]/g, ' ');
  if ([...text].every((ch) => ch.charCodeAt(0) <= 0xff)) return text;
  return formatter(currency, locale, 'code').format(num(amount)).replace(/[  ]/g, ' ');
}

/** Format a percentage for display, trimming trailing zeros ("12.5%"). */
export function formatPercent(rate: number): string {
  return `${Number(round2(rate).toFixed(2))}%`;
}
