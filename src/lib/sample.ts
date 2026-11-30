import type { AppData, Invoice, Party } from '../types';
import { addDaysISO, todayISO } from './dates';
import { uid } from './ids';
import { DEFAULT_PREFIX, formatInvoiceNumber } from './numbering';

export const emptyParty = (): Party => ({ name: '', email: '', address: '', taxId: '' });

export const sampleBusiness = (): Party => ({
  name: 'Acme Studio',
  email: 'hello@acme-studio.example',
  address: '123 Example Street\nSampletown, ST 00000',
  taxId: 'VAT 000 0000 00',
});

export const sampleClient = (): Party => ({
  name: 'Example Client Ltd',
  email: 'accounts@example-client.example',
  address: '42 Placeholder Avenue\nDemo City, DC 12345',
  taxId: '',
});

export function newInvoice(opts: {
  number: string;
  currency: string;
  from: Party;
  logo: string;
  to?: Party;
  today?: string;
}): Invoice {
  const issue = opts.today ?? todayISO();
  const now = new Date().toISOString();
  return {
    id: uid(),
    number: opts.number,
    issueDate: issue,
    dueDate: addDaysISO(issue, 30),
    currency: opts.currency,
    from: { ...opts.from },
    to: opts.to ? { ...opts.to } : emptyParty(),
    logo: opts.logo,
    items: [{ id: uid(), description: '', quantity: 1, unitPrice: 0, taxRate: 0 }],
    discount: { type: 'percent', value: 0 },
    notes: '',
    terms: 'Payment due within 30 days.',
    createdAt: now,
    updatedAt: now,
  };
}

export function sampleInvoice(): Invoice {
  const inv = newInvoice({
    number: formatInvoiceNumber(DEFAULT_PREFIX, 1),
    currency: 'USD',
    from: sampleBusiness(),
    logo: '',
    to: sampleClient(),
  });
  inv.items = [
    { id: uid(), description: 'Website design (homepage + 4 pages)', quantity: 1, unitPrice: 2400, taxRate: 10 },
    { id: uid(), description: 'Frontend development', quantity: 32, unitPrice: 85, taxRate: 10 },
    { id: uid(), description: 'Stock photography licence', quantity: 3, unitPrice: 49.99, taxRate: 0 },
  ];
  inv.discount = { type: 'percent', value: 5 };
  inv.notes = 'Thank you for your business!';
  inv.terms = 'Payment due within 30 days by bank transfer.\nPlease include the invoice number as the reference.';
  return inv;
}

export function defaultAppData(): AppData {
  return {
    version: 1,
    business: { party: sampleBusiness(), logo: '' },
    clients: [sampleClient()],
    invoices: [],
    settings: { prefix: DEFAULT_PREFIX, nextNumber: 1, defaultCurrency: 'USD' },
  };
}
