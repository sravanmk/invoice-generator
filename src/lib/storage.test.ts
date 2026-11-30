import { describe, expect, it } from 'vitest';
import type { AppData } from '../types';
import { defaultAppData, sampleInvoice } from './sample';
import {
  STORAGE_KEY,
  loadData,
  parseImport,
  parseInvoice,
  saveData,
  serializeExport,
  validateAppData,
} from './storage';

function memoryStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    store,
  };
}

function dataWithInvoice(): AppData {
  const data = defaultAppData();
  data.invoices.push(sampleInvoice());
  return data;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe('export / import round trip', () => {
  it('serialises to a versioned envelope and parses back to identical data', () => {
    const data = dataWithInvoice();
    const text = serializeExport(data, new Date('2026-01-02T03:04:05Z'));
    const parsed = JSON.parse(text);
    expect(parsed.format).toBe('invoice-generator');
    expect(parsed.exportedAt).toBe('2026-01-02T03:04:05.000Z');

    const result = parseImport(text);
    expect(result).toEqual({ ok: true, value: data });
  });

  it('also accepts the raw stored shape', () => {
    const data = dataWithInvoice();
    expect(validateAppData(clone(data))).toEqual({ ok: true, value: data });
  });

  it('fills in missing optional strings', () => {
    const data = clone(dataWithInvoice()) as unknown as { invoices: Record<string, unknown>[] };
    delete data.invoices[0].notes;
    const result = validateAppData(data);
    expect(result.ok && result.value.invoices[0].notes).toBe('');
  });

  it('strips unknown properties', () => {
    const data = clone(dataWithInvoice()) as unknown as Record<string, unknown>;
    data.evil = '<script>';
    const result = validateAppData(data);
    expect(result.ok && 'evil' in result.value).toBe(false);
  });
});

describe('import validation', () => {
  it('rejects text that is not JSON', () => {
    expect(parseImport('not json {')).toEqual({ ok: false, error: 'File is not valid JSON.' });
  });

  it('rejects non-objects and wrong versions', () => {
    expect(validateAppData([]).ok).toBe(false);
    expect(validateAppData(null).ok).toBe(false);
    const data = { ...clone(defaultAppData()), version: 2 };
    expect(validateAppData(data)).toEqual({ ok: false, error: 'version: unsupported version (expected 1)' });
  });

  it('reports the path of an invalid field', () => {
    const data = clone(dataWithInvoice());
    (data.invoices[0].items[1] as unknown as Record<string, unknown>).quantity = 'lots';
    expect(validateAppData(data)).toEqual({
      ok: false,
      error: 'invoices[0].items[1].quantity: expected a finite number',
    });
  });

  it('rejects invalid dates, currencies and discount types', () => {
    const badDate = clone(dataWithInvoice());
    badDate.invoices[0].dueDate = '2026-02-30';
    expect(validateAppData(badDate).ok).toBe(false);

    const badCurrency = clone(dataWithInvoice());
    badCurrency.invoices[0].currency = 'dollars';
    expect(validateAppData(badCurrency).ok).toBe(false);

    const badDiscount = clone(dataWithInvoice()) as unknown as { invoices: { discount: unknown }[] };
    badDiscount.invoices[0].discount = { type: 'bogus', value: 1 };
    expect(validateAppData(badDiscount).ok).toBe(false);
  });

  it('rejects out-of-range numbers', () => {
    const data = clone(dataWithInvoice());
    data.invoices[0].items[0].taxRate = 150;
    expect(validateAppData(data).ok).toBe(false);
    const neg = clone(dataWithInvoice());
    neg.invoices[0].items[0].quantity = -1;
    expect(validateAppData(neg).ok).toBe(false);
  });

  it('only accepts PNG/JPEG data URLs as logos', () => {
    const data = clone(dataWithInvoice());
    data.business.logo = 'javascript:alert(1)';
    expect(validateAppData(data)).toEqual({ ok: false, error: 'business.logo: expected a PNG or JPEG data URL' });
    data.business.logo = 'data:image/png;base64,iVBORw0KGgo=';
    expect(validateAppData(data).ok).toBe(true);
  });

  it('rejects duplicate invoice ids', () => {
    const data = dataWithInvoice();
    data.invoices.push(clone(data.invoices[0]));
    expect(validateAppData(data).ok).toBe(false);
  });

  it('validates a single invoice', () => {
    expect(() => parseInvoice({})).toThrow('invoice.id: is required');
  });
});

describe('localStorage persistence', () => {
  it('saves and loads data', () => {
    const storage = memoryStorage();
    const data = dataWithInvoice();
    expect(saveData(data, storage)).toBe(true);
    expect(storage.store.has(STORAGE_KEY)).toBe(true);
    expect(loadData(storage)).toEqual(data);
  });

  it('falls back to defaults when nothing is stored', () => {
    expect(loadData(memoryStorage())).toEqual(defaultAppData());
  });

  it('falls back to defaults on corrupt or invalid data', () => {
    expect(loadData(memoryStorage({ [STORAGE_KEY]: '{oops' }))).toEqual(defaultAppData());
    expect(loadData(memoryStorage({ [STORAGE_KEY]: '{"version":1}' }))).toEqual(defaultAppData());
  });

  it('never throws when storage is unavailable or full', () => {
    const throwing = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(loadData(throwing)).toEqual(defaultAppData());
    expect(saveData(defaultAppData(), throwing)).toBe(false);
    expect(saveData(defaultAppData(), null)).toBe(false);
  });
});
