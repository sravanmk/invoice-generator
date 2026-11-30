import type { AppData, Business, Discount, Invoice, LineItem, Party, Settings } from '../types';
import { isISODate } from './dates';
import { defaultAppData } from './sample';

export const STORAGE_KEY = 'invoice-generator:data:v1';
export const EXPORT_FORMAT = 'invoice-generator';

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

class ValidationError extends Error {}

const LOGO_RE = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;
const CURRENCY_RE = /^[A-Z]{3}$/;

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function fail(path: string, message: string): never {
  throw new ValidationError(`${path}: ${message}`);
}

function obj(v: unknown, path: string): Obj {
  if (!isObj(v)) fail(path, 'expected an object');
  return v;
}

function str(o: Obj, key: string, path: string, opts: { required?: boolean; max?: number } = {}): string {
  const v = o[key];
  if (v === undefined || v === null) {
    if (opts.required) fail(`${path}.${key}`, 'is required');
    return '';
  }
  if (typeof v !== 'string') fail(`${path}.${key}`, 'expected a string');
  if (opts.max !== undefined && v.length > opts.max) fail(`${path}.${key}`, 'is too long');
  return v;
}

function numField(o: Obj, key: string, path: string, opts: { min?: number; max?: number } = {}): number {
  const v = o[key];
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(`${path}.${key}`, 'expected a finite number');
  if (opts.min !== undefined && v < opts.min) fail(`${path}.${key}`, `must be at least ${opts.min}`);
  if (opts.max !== undefined && v > opts.max) fail(`${path}.${key}`, `must be at most ${opts.max}`);
  return v;
}

function arr(v: unknown, path: string): unknown[] {
  if (!Array.isArray(v)) fail(path, 'expected an array');
  return v;
}

function currency(o: Obj, key: string, path: string): string {
  const v = str(o, key, path, { required: true });
  if (!CURRENCY_RE.test(v)) fail(`${path}.${key}`, 'expected a 3-letter ISO currency code');
  return v;
}

function logo(o: Obj, key: string, path: string): string {
  const v = str(o, key, path);
  if (v && !LOGO_RE.test(v)) fail(`${path}.${key}`, 'expected a PNG or JPEG data URL');
  return v;
}

function parseParty(v: unknown, path: string): Party {
  const o = obj(v, path);
  return {
    name: str(o, 'name', path, { max: 500 }),
    email: str(o, 'email', path, { max: 500 }),
    address: str(o, 'address', path, { max: 2000 }),
    taxId: str(o, 'taxId', path, { max: 200 }),
  };
}

function parseItem(v: unknown, path: string): LineItem {
  const o = obj(v, path);
  return {
    id: str(o, 'id', path, { required: true }),
    description: str(o, 'description', path, { max: 2000 }),
    quantity: numField(o, 'quantity', path, { min: 0 }),
    unitPrice: numField(o, 'unitPrice', path),
    taxRate: numField(o, 'taxRate', path, { min: 0, max: 100 }),
  };
}

function parseDiscount(v: unknown, path: string): Discount {
  const o = obj(v, path);
  const type = o.type;
  if (type !== 'percent' && type !== 'fixed') fail(`${path}.type`, 'expected "percent" or "fixed"');
  const value = numField(o, 'value', path, { min: 0, max: type === 'percent' ? 100 : undefined });
  return { type, value };
}

function date(o: Obj, key: string, path: string): string {
  const v = o[key];
  if (!isISODate(v)) fail(`${path}.${key}`, 'expected a yyyy-mm-dd date');
  return v;
}

export function parseInvoice(v: unknown, path = 'invoice'): Invoice {
  const o = obj(v, path);
  return {
    id: str(o, 'id', path, { required: true }),
    number: str(o, 'number', path, { required: true, max: 100 }),
    issueDate: date(o, 'issueDate', path),
    dueDate: date(o, 'dueDate', path),
    currency: currency(o, 'currency', path),
    from: parseParty(o.from, `${path}.from`),
    to: parseParty(o.to, `${path}.to`),
    logo: logo(o, 'logo', path),
    items: arr(o.items, `${path}.items`).map((it, i) => parseItem(it, `${path}.items[${i}]`)),
    discount: parseDiscount(o.discount, `${path}.discount`),
    notes: str(o, 'notes', path, { max: 5000 }),
    terms: str(o, 'terms', path, { max: 5000 }),
    createdAt: str(o, 'createdAt', path),
    updatedAt: str(o, 'updatedAt', path),
  };
}

function parseSettings(v: unknown, path: string): Settings {
  const o = obj(v, path);
  return {
    prefix: str(o, 'prefix', path, { max: 20 }),
    nextNumber: Math.floor(numField(o, 'nextNumber', path, { min: 1 })),
    defaultCurrency: currency(o, 'defaultCurrency', path),
  };
}

function parseBusiness(v: unknown, path: string): Business {
  const o = obj(v, path);
  return { party: parseParty(o.party, `${path}.party`), logo: logo(o, 'logo', path) };
}

/** Validate untrusted data (e.g. an imported file) and return a clean AppData. */
export function validateAppData(input: unknown): Result<AppData> {
  try {
    const root = obj(input, 'data');
    // Accept both the export envelope and the raw stored shape.
    const o = root.format === EXPORT_FORMAT ? obj(root.data, 'data.data') : root;
    if (o.version !== 1) fail('version', 'unsupported version (expected 1)');
    const invoices = arr(o.invoices, 'invoices').map((inv, i) => parseInvoice(inv, `invoices[${i}]`));
    const ids = new Set<string>();
    for (const inv of invoices) {
      if (ids.has(inv.id)) fail('invoices', `duplicate invoice id "${inv.id}"`);
      ids.add(inv.id);
    }
    return {
      ok: true,
      value: {
        version: 1,
        business: parseBusiness(o.business, 'business'),
        clients: arr(o.clients, 'clients').map((c, i) => parseParty(c, `clients[${i}]`)),
        invoices,
        settings: parseSettings(o.settings, 'settings'),
      },
    };
  } catch (err) {
    if (err instanceof ValidationError) return { ok: false, error: err.message };
    throw err;
  }
}

/** Serialise data for download as a JSON backup file. */
export function serializeExport(data: AppData, now: Date = new Date()): string {
  return JSON.stringify({ format: EXPORT_FORMAT, exportedAt: now.toISOString(), data }, null, 2);
}

/** Parse a JSON backup file's text. Never throws. */
export function parseImport(text: string): Result<AppData> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'File is not valid JSON.' };
  }
  return validateAppData(parsed);
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function getStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Load saved data, falling back to defaults if missing, unreadable or invalid. */
export function loadData(storage: StorageLike | null = getStorage()): AppData {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return defaultAppData();
    const result = validateAppData(JSON.parse(raw));
    return result.ok ? result.value : defaultAppData();
  } catch {
    return defaultAppData();
  }
}

/** Persist data. Returns false if storage is unavailable or full. */
export function saveData(data: AppData, storage: StorageLike | null = getStorage()): boolean {
  try {
    if (!storage) return false;
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
