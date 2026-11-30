export interface Party {
  name: string;
  email: string;
  address: string;
  taxId: string;
}

export interface LineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  /** Tax rate for this line, as a percentage (e.g. 20 for 20%). */
  taxRate: number;
}

export type DiscountType = 'percent' | 'fixed';

export interface Discount {
  type: DiscountType;
  value: number;
}

export interface Invoice {
  id: string;
  number: string;
  issueDate: string; // yyyy-mm-dd
  dueDate: string; // yyyy-mm-dd
  currency: string; // ISO 4217
  from: Party;
  to: Party;
  /** Logo as a data URL (PNG or JPEG), or empty string. */
  logo: string;
  items: LineItem[];
  discount: Discount;
  notes: string;
  terms: string;
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  prefix: string;
  nextNumber: number;
  defaultCurrency: string;
}

export interface Business {
  party: Party;
  logo: string;
}

export interface AppData {
  version: 1;
  business: Business;
  clients: Party[];
  invoices: Invoice[];
  settings: Settings;
}
