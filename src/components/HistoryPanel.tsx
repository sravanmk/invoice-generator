import type { Invoice } from '../types';
import { formatDate } from '../lib/dates';
import { calculateTotals, formatMoney } from '../lib/money';

interface Props {
  invoices: Invoice[];
  currentId: string;
  onOpen: (invoice: Invoice) => void;
  onDuplicate: (invoice: Invoice) => void;
  onDelete: (invoice: Invoice) => void;
}

export function HistoryPanel({ invoices, currentId, onOpen, onDuplicate, onDelete }: Props) {
  const sorted = [...invoices].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return (
    <section className="card history" aria-labelledby="history-title">
      <h2 id="history-title">Saved invoices</h2>
      {sorted.length === 0 ? (
        <p className="muted">No saved invoices yet. Press “Save” to keep this one.</p>
      ) : (
        <ul>
          {sorted.map((inv) => (
            <li key={inv.id} className={inv.id === currentId ? 'current' : undefined}>
              <button type="button" className="history-open" onClick={() => onOpen(inv)}>
                <span className="history-num">{inv.number}</span>
                <span className="history-client">{inv.to.name || 'No client'}</span>
                <span className="history-meta">
                  {formatDate(inv.issueDate)} · {formatMoney(calculateTotals(inv.items, inv.discount).total, inv.currency)}
                </span>
              </button>
              <div className="history-actions">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => onDuplicate(inv)}
                  aria-label={`Duplicate invoice ${inv.number}`}
                  title="Duplicate"
                >
                  ⧉
                </button>
                <button
                  type="button"
                  className="icon-btn danger"
                  onClick={() => onDelete(inv)}
                  aria-label={`Delete invoice ${inv.number}`}
                  title="Delete"
                >
                  ×
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
