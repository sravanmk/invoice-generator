import type { Invoice, Party } from '../types';
import { formatDate } from '../lib/dates';
import { calculateTotals, formatMoney, formatPercent } from '../lib/money';

function PartyBlock({ title, party }: { title: string; party: Party }) {
  return (
    <div className="pv-party">
      <h3 className="pv-label">{title}</h3>
      <p className="pv-strong">{party.name || '—'}</p>
      {party.address && <p className="pv-pre">{party.address}</p>}
      {party.email && <p>{party.email}</p>}
      {party.taxId && <p>{party.taxId}</p>}
    </div>
  );
}

/** HTML preview laid out to match the generated PDF. */
export function InvoicePreview({ invoice }: { invoice: Invoice }) {
  const totals = calculateTotals(invoice.items, invoice.discount);
  const money = (n: number) => formatMoney(n, invoice.currency);
  const items = invoice.items.filter((it) => it.description.trim() || it.unitPrice !== 0);

  return (
    <article className="paper" aria-label={`Preview of invoice ${invoice.number}`}>
      <header className="pv-head">
        <div className="pv-logo">
          {invoice.logo ? (
            <img src={invoice.logo} alt={`${invoice.from.name || 'Business'} logo`} />
          ) : (
            <span className="pv-brand">{invoice.from.name}</span>
          )}
        </div>
        <div className="pv-title">
          <h2>INVOICE</h2>
          <p>{invoice.number}</p>
        </div>
      </header>

      <section className="pv-parties">
        <PartyBlock title="From" party={invoice.from} />
        <PartyBlock title="Bill to" party={invoice.to} />
        <dl className="pv-meta">
          <dt className="pv-label">Issue date</dt>
          <dd>{formatDate(invoice.issueDate)}</dd>
          <dt className="pv-label">Due date</dt>
          <dd>{formatDate(invoice.dueDate)}</dd>
          <dt className="pv-label">Amount due</dt>
          <dd className="pv-strong">{money(totals.total)}</dd>
        </dl>
      </section>

      <div className="pv-table-wrap">
        <table className="pv-table">
          <thead>
            <tr>
              <th scope="col">Description</th>
              <th scope="col" className="num">Qty</th>
              <th scope="col" className="num">Unit price</th>
              <th scope="col" className="num">Tax</th>
              <th scope="col" className="num">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && (
              <tr>
                <td colSpan={5} className="pv-empty">
                  No line items yet
                </td>
              </tr>
            )}
            {items.map((it) => {
              const line = totals.lines[invoice.items.indexOf(it)];
              return (
                <tr key={it.id}>
                  <td>{it.description}</td>
                  <td className="num">{it.quantity}</td>
                  <td className="num">{money(it.unitPrice)}</td>
                  <td className="num">{formatPercent(it.taxRate)}</td>
                  <td className="num">{money(line.net)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <dl className="pv-totals">
        <div>
          <dt>Subtotal</dt>
          <dd>{money(totals.subtotal)}</dd>
        </div>
        {totals.discount > 0 && (
          <div>
            <dt>
              Discount
              {invoice.discount.type === 'percent' ? ` (${formatPercent(invoice.discount.value)})` : ''}
            </dt>
            <dd>−{money(totals.discount)}</dd>
          </div>
        )}
        <div>
          <dt>Tax</dt>
          <dd>{money(totals.tax)}</dd>
        </div>
        <div className="pv-grand">
          <dt>Total ({invoice.currency})</dt>
          <dd>{money(totals.total)}</dd>
        </div>
      </dl>

      {(invoice.notes || invoice.terms) && (
        <footer className="pv-notes">
          {invoice.notes && (
            <div>
              <h3 className="pv-label">Notes</h3>
              <p className="pv-pre">{invoice.notes}</p>
            </div>
          )}
          {invoice.terms && (
            <div>
              <h3 className="pv-label">Payment terms</h3>
              <p className="pv-pre">{invoice.terms}</p>
            </div>
          )}
        </footer>
      )}
    </article>
  );
}
