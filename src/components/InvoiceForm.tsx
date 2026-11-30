import { useId, useRef, useState } from 'react';
import type { Invoice, LineItem, Party } from '../types';
import { uid } from '../lib/ids';
import { logoFromFile } from '../lib/image';
import { CURRENCIES, calculateTotals, formatMoney } from '../lib/money';
import { NumberInput } from './NumberInput';

interface Props {
  invoice: Invoice;
  clients: Party[];
  onChange: (invoice: Invoice) => void;
  onStatus: (message: string) => void;
}

function PartyFields({
  legend,
  party,
  onChange,
  children,
}: {
  legend: string;
  party: Party;
  onChange: (party: Party) => void;
  children?: React.ReactNode;
}) {
  const id = useId();
  const set = (key: keyof Party) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    onChange({ ...party, [key]: e.target.value });
  return (
    <fieldset className="card">
      <legend>{legend}</legend>
      {children}
      <div className="field">
        <label htmlFor={`${id}-name`}>Name</label>
        <input id={`${id}-name`} value={party.name} onChange={set('name')} autoComplete="organization" />
      </div>
      <div className="field">
        <label htmlFor={`${id}-email`}>Email</label>
        <input id={`${id}-email`} type="email" value={party.email} onChange={set('email')} autoComplete="email" />
      </div>
      <div className="field">
        <label htmlFor={`${id}-address`}>Address</label>
        <textarea id={`${id}-address`} rows={3} value={party.address} onChange={set('address')} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-tax`}>Tax / VAT ID</label>
        <input id={`${id}-tax`} value={party.taxId} onChange={set('taxId')} />
      </div>
    </fieldset>
  );
}

export function InvoiceForm({ invoice, clients, onChange, onStatus }: Props) {
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [logoError, setLogoError] = useState('');
  const totals = calculateTotals(invoice.items, invoice.discount);
  const money = (n: number) => formatMoney(n, invoice.currency);

  const update = <K extends keyof Invoice>(key: K, value: Invoice[K]) => onChange({ ...invoice, [key]: value });

  const updateItem = (itemId: string, patch: Partial<LineItem>) =>
    update(
      'items',
      invoice.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)),
    );

  const addItem = () => {
    const last = invoice.items[invoice.items.length - 1];
    update('items', [
      ...invoice.items,
      { id: uid(), description: '', quantity: 1, unitPrice: 0, taxRate: last?.taxRate ?? 0 },
    ]);
  };

  const removeItem = (itemId: string) => update('items', invoice.items.filter((it) => it.id !== itemId));

  const moveItem = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= invoice.items.length) return;
    const items = [...invoice.items];
    [items[index], items[target]] = [items[target], items[index]];
    update('items', items);
  };

  const onLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const logo = await logoFromFile(file);
      setLogoError('');
      update('logo', logo);
      onStatus('Logo added.');
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Could not load that image.');
    }
  };

  return (
    <form className="form" onSubmit={(e) => e.preventDefault()} aria-label="Invoice details">
      <fieldset className="card">
        <legend>Invoice</legend>
        <div className="grid-2">
          <div className="field">
            <label htmlFor={`${id}-number`}>Invoice number</label>
            <input id={`${id}-number`} value={invoice.number} onChange={(e) => update('number', e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor={`${id}-currency`}>Currency</label>
            <select id={`${id}-currency`} value={invoice.currency} onChange={(e) => update('currency', e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${id}-issue`}>Issue date</label>
            <input
              id={`${id}-issue`}
              type="date"
              value={invoice.issueDate}
              required
              onChange={(e) => e.target.value && update('issueDate', e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor={`${id}-due`}>Due date</label>
            <input
              id={`${id}-due`}
              type="date"
              value={invoice.dueDate}
              min={invoice.issueDate}
              required
              onChange={(e) => e.target.value && update('dueDate', e.target.value)}
            />
          </div>
        </div>
      </fieldset>

      <PartyFields legend="From (your business)" party={invoice.from} onChange={(p) => update('from', p)}>
        <div className="logo-row">
          {invoice.logo ? (
            <img className="logo-thumb" src={invoice.logo} alt="Your logo" />
          ) : (
            <span className="logo-placeholder" aria-hidden="true">
              Logo
            </span>
          )}
          <div className="logo-actions">
            <input
              ref={fileRef}
              id={`${id}-logo`}
              className="visually-hidden"
              type="file"
              accept="image/png,image/jpeg"
              onChange={onLogo}
            />
            <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
              {invoice.logo ? 'Change logo' : 'Upload logo'}
            </button>
            {invoice.logo && (
              <button type="button" className="btn btn-ghost" onClick={() => update('logo', '')}>
                Remove
              </button>
            )}
          </div>
        </div>
        {logoError && (
          <p className="error" role="alert">
            {logoError}
          </p>
        )}
      </PartyFields>

      <PartyFields legend="Bill to" party={invoice.to} onChange={(p) => update('to', p)}>
        {clients.length > 0 && (
          <div className="field">
            <label htmlFor={`${id}-client`}>Saved clients</label>
            <select
              id={`${id}-client`}
              value=""
              onChange={(e) => {
                const client = clients[Number(e.target.value)];
                if (client) update('to', { ...client });
              }}
            >
              <option value="">Choose a saved client…</option>
              {clients.map((c, i) => (
                <option key={`${c.name}-${i}`} value={i}>
                  {c.name || '(unnamed)'}
                </option>
              ))}
            </select>
          </div>
        )}
      </PartyFields>

      <fieldset className="card">
        <legend>Line items</legend>
        <ol className="items">
          {invoice.items.map((item, i) => {
            const n = i + 1;
            const line = totals.lines[i];
            return (
              <li key={item.id} className="item">
                <div className="field item-desc">
                  <label htmlFor={`${id}-d-${item.id}`}>Description</label>
                  <input
                    id={`${id}-d-${item.id}`}
                    aria-label={`Item ${n} description`}
                    value={item.description}
                    placeholder="What did you provide?"
                    onChange={(e) => updateItem(item.id, { description: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor={`${id}-q-${item.id}`}>Qty</label>
                  <NumberInput
                    id={`${id}-q-${item.id}`}
                    aria-label={`Item ${n} quantity`}
                    min={0}
                    step="any"
                    value={item.quantity}
                    onChange={(v) => updateItem(item.id, { quantity: Math.max(0, v) })}
                  />
                </div>
                <div className="field">
                  <label htmlFor={`${id}-p-${item.id}`}>Unit price</label>
                  <NumberInput
                    id={`${id}-p-${item.id}`}
                    aria-label={`Item ${n} unit price`}
                    step="0.01"
                    value={item.unitPrice}
                    onChange={(v) => updateItem(item.id, { unitPrice: v })}
                  />
                </div>
                <div className="field">
                  <label htmlFor={`${id}-t-${item.id}`}>Tax %</label>
                  <NumberInput
                    id={`${id}-t-${item.id}`}
                    aria-label={`Item ${n} tax rate (%)`}
                    min={0}
                    max={100}
                    step="any"
                    value={item.taxRate}
                    onChange={(v) => updateItem(item.id, { taxRate: Math.min(100, Math.max(0, v)) })}
                  />
                </div>
                <div className="item-footer">
                  <span className="item-amount" aria-label={`Item ${n} amount`}>
                    {money(line?.net ?? 0)}
                  </span>
                  <div className="item-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => moveItem(i, -1)}
                      disabled={i === 0}
                      aria-label={`Move item ${n} up`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => moveItem(i, 1)}
                      disabled={i === invoice.items.length - 1}
                      aria-label={`Move item ${n} down`}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      onClick={() => removeItem(item.id)}
                      aria-label={`Remove item ${n}`}
                    >
                      ×
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        <button type="button" className="btn" onClick={addItem}>
          + Add line item
        </button>
      </fieldset>

      <fieldset className="card">
        <legend>Discount</legend>
        <div className="grid-2">
          <div className="field">
            <label htmlFor={`${id}-dtype`}>Type</label>
            <select
              id={`${id}-dtype`}
              value={invoice.discount.type}
              onChange={(e) =>
                update('discount', { type: e.target.value === 'fixed' ? 'fixed' : 'percent', value: invoice.discount.value })
              }
            >
              <option value="percent">Percentage (%)</option>
              <option value="fixed">Fixed amount ({invoice.currency})</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${id}-dvalue`}>Value</label>
            <NumberInput
              id={`${id}-dvalue`}
              min={0}
              max={invoice.discount.type === 'percent' ? 100 : undefined}
              step="any"
              value={invoice.discount.value}
              onChange={(v) =>
                update('discount', {
                  ...invoice.discount,
                  value: Math.max(0, invoice.discount.type === 'percent' ? Math.min(100, v) : v),
                })
              }
            />
          </div>
        </div>
        <dl className="mini-totals">
          <div>
            <dt>Subtotal</dt>
            <dd>{money(totals.subtotal)}</dd>
          </div>
          <div>
            <dt>Discount</dt>
            <dd>−{money(totals.discount)}</dd>
          </div>
          <div>
            <dt>Tax</dt>
            <dd>{money(totals.tax)}</dd>
          </div>
          <div className="grand">
            <dt>Total</dt>
            <dd>{money(totals.total)}</dd>
          </div>
        </dl>
      </fieldset>

      <fieldset className="card">
        <legend>Notes &amp; terms</legend>
        <div className="field">
          <label htmlFor={`${id}-notes`}>Notes</label>
          <textarea id={`${id}-notes`} rows={3} value={invoice.notes} onChange={(e) => update('notes', e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-terms`}>Payment terms</label>
          <textarea id={`${id}-terms`} rows={3} value={invoice.terms} onChange={(e) => update('terms', e.target.value)} />
        </div>
      </fieldset>
    </form>
  );
}
