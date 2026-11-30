import { describe, expect, it } from 'vitest';
import { defaultAppData, sampleInvoice } from './sample';
import { deleteInvoice, duplicateInvoice, saveInvoice, suggestNumber, upsertClient } from './invoices';

describe('saveInvoice', () => {
  it('inserts a new invoice and advances the number counter', () => {
    const data = defaultAppData();
    const inv = { ...sampleInvoice(), number: suggestNumber(data) };
    const saved = saveInvoice(data, inv, new Date('2026-03-01T00:00:00Z'));
    expect(saved.invoices).toHaveLength(1);
    expect(saved.invoices[0].updatedAt).toBe('2026-03-01T00:00:00.000Z');
    expect(saved.settings.nextNumber).toBe(2);
    expect(suggestNumber(saved)).toBe('INV-0002');
  });

  it('updates an existing invoice in place', () => {
    const inv = sampleInvoice();
    const once = saveInvoice(defaultAppData(), inv);
    const twice = saveInvoice(once, { ...inv, notes: 'changed' });
    expect(twice.invoices).toHaveLength(1);
    expect(twice.invoices[0].notes).toBe('changed');
  });

  it('remembers business details, client and currency', () => {
    const inv = sampleInvoice();
    inv.from.name = 'Acme Studio Two';
    inv.to = { name: 'New Client Example', email: '', address: '', taxId: '' };
    inv.currency = 'EUR';
    const saved = saveInvoice(defaultAppData(), inv);
    expect(saved.business.party.name).toBe('Acme Studio Two');
    expect(saved.clients.map((c) => c.name)).toContain('New Client Example');
    expect(saved.settings.defaultCurrency).toBe('EUR');
  });

  it('does not reuse a number after the latest invoice is deleted', () => {
    let data = saveInvoice(defaultAppData(), { ...sampleInvoice(), number: 'INV-0005' });
    data = deleteInvoice(data, data.invoices[0].id);
    expect(data.invoices).toHaveLength(0);
    expect(suggestNumber(data)).toBe('INV-0006');
  });
});

describe('upsertClient', () => {
  const c = (name: string, email = '') => ({ name, email, address: '', taxId: '' });

  it('replaces a client with the same name (case-insensitive)', () => {
    const result = upsertClient([c('Example Client Ltd', 'old@example.com')], c('example client ltd ', 'new@example.com'));
    expect(result).toHaveLength(1);
    expect(result[0].email).toBe('new@example.com');
  });

  it('ignores clients without a name', () => {
    expect(upsertClient([], c('  '))).toEqual([]);
  });
});

describe('duplicateInvoice', () => {
  it('creates a fresh draft with a new id, number and dates', () => {
    const source = { ...sampleInvoice(), issueDate: '2026-01-01', dueDate: '2026-01-15' };
    const data = saveInvoice(defaultAppData(), source);
    const copy = duplicateInvoice(data, source, '2026-06-10');
    expect(copy.id).not.toBe(source.id);
    expect(copy.number).toBe('INV-0002');
    expect(copy.issueDate).toBe('2026-06-10');
    expect(copy.dueDate).toBe('2026-06-24');
    expect(copy.items.map((i) => i.description)).toEqual(source.items.map((i) => i.description));
    expect(copy.items.every((it, i) => it.id !== source.items[i].id)).toBe(true);
  });

  it('does not share nested objects with the source', () => {
    const source = sampleInvoice();
    const copy = duplicateInvoice(defaultAppData(), source);
    copy.to.name = 'Changed';
    copy.items[0].quantity = 99;
    expect(source.to.name).toBe('Example Client Ltd');
    expect(source.items[0].quantity).toBe(1);
  });
});
