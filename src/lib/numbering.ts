import type { Invoice } from '../types';

export const DEFAULT_PREFIX = 'INV-';
const PAD = 4;

/** formatInvoiceNumber('INV-', 7) -> "INV-0007" */
export function formatInvoiceNumber(prefix: string, n: number, pad = PAD): string {
  const safe = Math.max(1, Math.floor(Number.isFinite(n) ? n : 1));
  return `${prefix}${String(safe).padStart(pad, '0')}`;
}

/**
 * Extract the sequence number from an invoice number with the given prefix.
 * Returns null if it doesn't match (e.g. a custom, hand-typed number).
 */
export function parseInvoiceNumber(value: string, prefix: string): number | null {
  const trimmed = value.trim();
  if (!trimmed.startsWith(prefix)) return null;
  const rest = trimmed.slice(prefix.length);
  if (!/^\d+$/.test(rest)) return null;
  const n = Number.parseInt(rest, 10);
  return n > 0 ? n : null;
}

/**
 * The next sequence number: one past the highest existing invoice with this
 * prefix, but never below the stored counter (so deleting the most recent
 * invoice does not cause its number to be reused).
 */
export function nextSequence(invoices: Pick<Invoice, 'number'>[], prefix: string, counter = 1): number {
  let max = 0;
  for (const inv of invoices) {
    const n = parseInvoiceNumber(inv.number, prefix);
    if (n !== null && n > max) max = n;
  }
  return Math.max(max + 1, Math.floor(counter) || 1);
}

export function nextInvoiceNumber(
  invoices: Pick<Invoice, 'number'>[],
  prefix: string,
  counter = 1,
): string {
  return formatInvoiceNumber(prefix, nextSequence(invoices, prefix, counter));
}
