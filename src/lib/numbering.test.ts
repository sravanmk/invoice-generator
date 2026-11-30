import { describe, expect, it } from 'vitest';
import { formatInvoiceNumber, nextInvoiceNumber, nextSequence, parseInvoiceNumber } from './numbering';

const inv = (number: string) => ({ number });

describe('formatInvoiceNumber', () => {
  it('zero-pads to four digits', () => {
    expect(formatInvoiceNumber('INV-', 7)).toBe('INV-0007');
    expect(formatInvoiceNumber('', 42)).toBe('0042');
  });

  it('grows beyond the padding', () => {
    expect(formatInvoiceNumber('INV-', 12345)).toBe('INV-12345');
  });

  it('never produces numbers below 1', () => {
    expect(formatInvoiceNumber('INV-', 0)).toBe('INV-0001');
    expect(formatInvoiceNumber('INV-', Number.NaN)).toBe('INV-0001');
  });
});

describe('parseInvoiceNumber', () => {
  it('extracts the sequence for a matching prefix', () => {
    expect(parseInvoiceNumber('INV-0042', 'INV-')).toBe(42);
    expect(parseInvoiceNumber('  INV-9 ', 'INV-')).toBe(9);
  });

  it('rejects other prefixes and custom numbers', () => {
    expect(parseInvoiceNumber('ACME-0042', 'INV-')).toBeNull();
    expect(parseInvoiceNumber('INV-12a', 'INV-')).toBeNull();
    expect(parseInvoiceNumber('INV-', 'INV-')).toBeNull();
    expect(parseInvoiceNumber('INV-0000', 'INV-')).toBeNull();
  });
});

describe('nextInvoiceNumber', () => {
  it('starts at 1', () => {
    expect(nextInvoiceNumber([], 'INV-')).toBe('INV-0001');
  });

  it('increments past the highest existing number, ignoring order and gaps', () => {
    expect(nextInvoiceNumber([inv('INV-0003'), inv('INV-0010'), inv('INV-0004')], 'INV-')).toBe('INV-0011');
  });

  it('ignores invoices with a different prefix or custom number', () => {
    expect(nextInvoiceNumber([inv('INV-0002'), inv('OLD-0099'), inv('Special')], 'INV-')).toBe('INV-0003');
  });

  it('never goes below the stored counter, so deleted numbers are not reused', () => {
    expect(nextSequence([inv('INV-0002')], 'INV-', 8)).toBe(8);
    expect(nextSequence([inv('INV-0009')], 'INV-', 8)).toBe(10);
  });

  it('rolls over the padding width', () => {
    expect(nextInvoiceNumber([inv('INV-9999')], 'INV-')).toBe('INV-10000');
  });
});
