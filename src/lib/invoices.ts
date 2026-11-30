import type { AppData, Invoice, Party } from '../types';
import { addDaysISO, todayISO } from './dates';
import { uid } from './ids';
import { nextInvoiceNumber, parseInvoiceNumber } from './numbering';

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Add a client, or replace an existing one with the same name. */
export function upsertClient(clients: Party[], client: Party): Party[] {
  if (!client.name.trim()) return clients;
  const i = clients.findIndex((c) => sameName(c.name, client.name));
  if (i === -1) return [...clients, { ...client }];
  return clients.map((c, j) => (j === i ? { ...client } : c));
}

/**
 * Save (insert or update) an invoice. Also remembers the business details
 * and logo, the client, the currency, and advances the number counter.
 */
export function saveInvoice(data: AppData, invoice: Invoice, now: Date = new Date()): AppData {
  const saved: Invoice = { ...invoice, updatedAt: now.toISOString() };
  const exists = data.invoices.some((inv) => inv.id === invoice.id);
  const invoices = exists
    ? data.invoices.map((inv) => (inv.id === invoice.id ? saved : inv))
    : [...data.invoices, saved];
  const seq = parseInvoiceNumber(invoice.number, data.settings.prefix);
  return {
    ...data,
    invoices,
    business: { party: { ...invoice.from }, logo: invoice.logo },
    clients: upsertClient(data.clients, invoice.to),
    settings: {
      ...data.settings,
      defaultCurrency: invoice.currency,
      nextNumber: Math.max(data.settings.nextNumber, seq === null ? 1 : seq + 1),
    },
  };
}

export function deleteInvoice(data: AppData, id: string): AppData {
  return { ...data, invoices: data.invoices.filter((inv) => inv.id !== id) };
}

/** The number a brand-new invoice should get. */
export function suggestNumber(data: AppData): string {
  return nextInvoiceNumber(data.invoices, data.settings.prefix, data.settings.nextNumber);
}

/**
 * Copy an invoice as a new, unsaved draft with a fresh id and number,
 * dated today and keeping the original payment period.
 */
export function duplicateInvoice(data: AppData, source: Invoice, today: string = todayISO()): Invoice {
  const period = Math.round(
    (Date.parse(`${source.dueDate}T00:00:00Z`) - Date.parse(`${source.issueDate}T00:00:00Z`)) / 86_400_000,
  );
  const now = new Date().toISOString();
  return {
    ...source,
    id: uid(),
    number: suggestNumber(data),
    issueDate: today,
    dueDate: addDaysISO(today, Number.isFinite(period) && period >= 0 ? period : 30),
    from: { ...source.from },
    to: { ...source.to },
    items: source.items.map((it) => ({ ...it, id: uid() })),
    discount: { ...source.discount },
    createdAt: now,
    updatedAt: now,
  };
}

