import { describe, expect, it } from 'vitest';
import type { LineItem } from '../types';
import {
  calculateTotals,
  discountAmount,
  formatMoney,
  formatMoneyForPdf,
  formatPercent,
  lineNet,
  round2,
} from './money';

const item = (quantity: number, unitPrice: number, taxRate = 0, id = 'x'): LineItem => ({
  id,
  description: '',
  quantity,
  unitPrice,
  taxRate,
});

describe('round2', () => {
  it('rounds half away from zero despite float representation', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(2.675)).toBe(2.68);
    expect(round2(1.255)).toBe(1.26);
    expect(round2(-1.005)).toBe(-1.01);
  });

  it('cleans up float noise', () => {
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(round2(1.234)).toBe(1.23);
  });

  it('handles zero, -0 and non-finite values', () => {
    expect(Object.is(round2(-0.001), 0)).toBe(true);
    expect(round2(Number.NaN)).toBe(0);
    expect(round2(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('lineNet', () => {
  it('multiplies quantity by unit price and rounds', () => {
    expect(lineNet(item(3, 49.99))).toBe(149.97);
    expect(lineNet(item(0.5, 0.333))).toBe(0.17);
    expect(lineNet(item(Number.NaN, 10))).toBe(0);
  });
});

describe('discountAmount', () => {
  it('applies percentage discounts', () => {
    expect(discountAmount(200, { type: 'percent', value: 12.5 })).toBe(25);
  });

  it('clamps fixed discounts to the subtotal and ignores negatives', () => {
    expect(discountAmount(50, { type: 'fixed', value: 80 })).toBe(50);
    expect(discountAmount(50, { type: 'fixed', value: -5 })).toBe(0);
    expect(discountAmount(50, { type: 'percent', value: 150 })).toBe(50);
  });

  it('is zero for an empty invoice', () => {
    expect(discountAmount(0, { type: 'fixed', value: 10 })).toBe(0);
  });
});

describe('calculateTotals', () => {
  it('sums lines with no tax or discount', () => {
    const t = calculateTotals([item(2, 10), item(1, 5.5)], { type: 'percent', value: 0 });
    expect(t.subtotal).toBe(25.5);
    expect(t.tax).toBe(0);
    expect(t.total).toBe(25.5);
  });

  it('applies a different tax rate per line', () => {
    const t = calculateTotals(
      [item(1, 100, 20, 'a'), item(2, 50, 5, 'b'), item(1, 30, 0, 'c')],
      { type: 'percent', value: 0 },
    );
    expect(t.subtotal).toBe(230);
    expect(t.lines.map((l) => l.tax)).toEqual([20, 5, 0]);
    expect(t.tax).toBe(25);
    expect(t.total).toBe(255);
  });

  it('spreads the discount across lines before tax', () => {
    // 10% off 200 -> each line taxed on 90% of its net
    const t = calculateTotals([item(1, 100, 20), item(1, 100, 0)], { type: 'percent', value: 10 });
    expect(t.discount).toBe(20);
    expect(t.taxableTotal).toBe(180);
    expect(t.tax).toBe(18);
    expect(t.total).toBe(198);
  });

  it('handles fixed discounts with mixed tax rates', () => {
    const t = calculateTotals([item(1, 300, 10), item(1, 100, 0)], { type: 'fixed', value: 40 });
    // factor = 360/400 = 0.9; tax = 300 * 0.9 * 10% = 27
    expect(t.discount).toBe(40);
    expect(t.tax).toBe(27);
    expect(t.total).toBe(387);
  });

  it('rounds tax per line to 2 decimals', () => {
    const t = calculateTotals([item(1, 0.05, 10), item(1, 0.05, 10)], { type: 'percent', value: 0 });
    // each line: 0.005 -> 0.01
    expect(t.lines.map((l) => l.tax)).toEqual([0.01, 0.01]);
    expect(t.tax).toBe(0.02);
    expect(t.total).toBe(0.12);
  });

  it('keeps totals exact to the cent for awkward values', () => {
    const t = calculateTotals([item(3, 19.99, 8.25), item(7, 0.1, 8.25)], { type: 'percent', value: 0 });
    expect(t.subtotal).toBe(60.67);
    expect(t.tax).toBe(5.01); // 4.95 + 0.06
    expect(t.total).toBe(65.68);
  });

  it('returns zeros for no items', () => {
    const t = calculateTotals([], { type: 'fixed', value: 10 });
    expect(t).toMatchObject({ subtotal: 0, discount: 0, tax: 0, total: 0 });
  });
});

describe('formatMoney', () => {
  it('formats with Intl currency rules', () => {
    expect(formatMoney(1234.5, 'USD')).toBe('$1,234.50');
    expect(formatMoney(1234.5, 'GBP')).toBe('£1,234.50');
    expect(formatMoney(1234.5, 'JPY')).toBe('¥1,235');
    expect(formatMoney(-5, 'USD')).toBe('-$5.00');
  });

  it('respects the locale', () => {
    expect(formatMoney(1234.5, 'EUR', 'de-DE').replace(/\s/g, ' ')).toBe('1.234,50 €');
  });

  it('falls back to USD for an unknown currency code', () => {
    expect(formatMoney(1, 'NOPE')).toBe('$1.00');
  });

  it('uses ISO codes in PDFs when the symbol is outside Latin-1', () => {
    expect(formatMoneyForPdf(1000, 'USD')).toBe('$1,000.00');
    expect(formatMoneyForPdf(1000, 'INR')).toBe('INR 1,000.00');
    expect(formatMoneyForPdf(1000, 'EUR')).toBe('EUR 1,000.00');
  });
});

describe('formatPercent', () => {
  it('trims trailing zeros', () => {
    expect(formatPercent(20)).toBe('20%');
    expect(formatPercent(12.5)).toBe('12.5%');
    expect(formatPercent(8.255)).toBe('8.26%');
  });
});
