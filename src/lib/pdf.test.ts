import { describe, expect, it } from 'vitest';
import { sampleInvoice } from './sample';
import { buildInvoicePdf, pdfFilename, pdfSafe } from './pdf';

describe('pdfSafe', () => {
  it('maps typographic characters to ones the built-in fonts can draw', () => {
    expect(pdfSafe('Design — “final” … ’s')).toBe('Design - "final" ... \'s');
    expect(pdfSafe('Café £5')).toBe('Café £5');
    expect(pdfSafe('東京')).toBe('??');
  });
});

describe('pdfFilename', () => {
  it('combines number and client and strips unsafe characters', () => {
    expect(pdfFilename({ number: 'INV-0001', to: { name: 'Example Client Ltd', email: '', address: '', taxId: '' } })).toBe(
      'INV-0001 Example Client Ltd.pdf',
    );
    expect(pdfFilename({ number: 'A/B:C', to: { name: '', email: '', address: '', taxId: '' } })).toBe('A-B-C.pdf');
    expect(pdfFilename({ number: ' ', to: { name: '', email: '', address: '', taxId: '' } })).toBe('invoice.pdf');
  });
});

describe('buildInvoicePdf', () => {
  it('produces a PDF document', () => {
    const doc = buildInvoicePdf(sampleInvoice());
    const out = doc.output();
    expect(out.startsWith('%PDF-')).toBe(true);
    expect(doc.getNumberOfPages()).toBe(1);
  });

  it('paginates long invoices', () => {
    const inv = sampleInvoice();
    inv.items = Array.from({ length: 80 }, (_, i) => ({
      id: String(i),
      description: `Line ${i + 1}`,
      quantity: 1,
      unitPrice: 10,
      taxRate: 0,
    }));
    expect(buildInvoicePdf(inv).getNumberOfPages()).toBeGreaterThan(1);
  });
});
