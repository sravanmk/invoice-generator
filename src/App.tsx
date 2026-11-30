import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppData, Invoice } from './types';
import { InvoiceForm } from './components/InvoiceForm';
import { InvoicePreview } from './components/InvoicePreview';
import { HistoryPanel } from './components/HistoryPanel';
import { todayISO } from './lib/dates';
import { downloadBlob } from './lib/image';
import { deleteInvoice, duplicateInvoice, saveInvoice, suggestNumber } from './lib/invoices';
import { newInvoice, sampleInvoice } from './lib/sample';
import { loadData, parseImport, saveData, serializeExport } from './lib/storage';

function freshInvoice(data: AppData): Invoice {
  return newInvoice({
    number: suggestNumber(data),
    currency: data.settings.defaultCurrency,
    from: data.business.party,
    logo: data.business.logo,
  });
}

function initialDraft(data: AppData): Invoice {
  if (data.invoices.length > 0) {
    return [...data.invoices].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  }
  // First visit: show a filled-in example so the preview isn't empty.
  return { ...sampleInvoice(), number: suggestNumber(data) };
}

type View = 'edit' | 'preview';

export default function App() {
  const [data, setData] = useState<AppData>(() => loadData());
  const [draft, setDraft] = useState<Invoice>(() => initialDraft(data));
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState('');
  const [view, setView] = useState<View>('edit');
  const [pdfBusy, setPdfBusy] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  const persist = useCallback((next: AppData, message: string) => {
    setData(next);
    const ok = saveData(next);
    setStatus(ok ? message : `${message} (Warning: could not write to browser storage.)`);
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  useEffect(() => {
    if (!status) return;
    const t = setTimeout(() => setStatus(''), 4000);
    return () => clearTimeout(t);
  }, [status]);

  const confirmDiscard = () => !dirty || window.confirm('You have unsaved changes. Discard them?');

  const editDraft = (invoice: Invoice) => {
    setDraft(invoice);
    setDirty(true);
  };

  const onNew = () => {
    if (!confirmDiscard()) return;
    setDraft(freshInvoice(data));
    setDirty(false);
    setView('edit');
    setStatus('Started a new invoice.');
  };

  const onSave = () => {
    const next = saveInvoice(data, draft);
    const saved = next.invoices.find((inv) => inv.id === draft.id);
    if (saved) setDraft(saved);
    setDirty(false);
    persist(next, `Saved ${draft.number}.`);
  };

  const onDuplicate = (source: Invoice) => {
    if (source.id === draft.id ? false : !confirmDiscard()) return;
    const copy = duplicateInvoice(data, source.id === draft.id ? draft : source, todayISO());
    setDraft(copy);
    setDirty(true);
    setView('edit');
    setStatus(`Duplicated as ${copy.number} (not saved yet).`);
  };

  const onOpen = (invoice: Invoice) => {
    if (invoice.id === draft.id || !confirmDiscard()) return;
    setDraft(invoice);
    setDirty(false);
    setStatus(`Opened ${invoice.number}.`);
  };

  const onDelete = (invoice: Invoice) => {
    if (!window.confirm(`Delete invoice ${invoice.number}? This cannot be undone.`)) return;
    const next = deleteInvoice(data, invoice.id);
    persist(next, `Deleted ${invoice.number}.`);
    if (invoice.id === draft.id) {
      setDraft(freshInvoice(next));
      setDirty(false);
    }
  };

  const onDownloadPdf = async () => {
    setPdfBusy(true);
    try {
      // Loaded on demand so the PDF library doesn't slow down the first paint.
      const { downloadInvoicePdf } = await import('./lib/pdf');
      downloadInvoicePdf(draft);
      setStatus(`Downloaded ${draft.number} as PDF.`);
    } catch {
      setStatus('Sorry, the PDF could not be generated.');
    } finally {
      setPdfBusy(false);
    }
  };

  const onExport = () => {
    const blob = new Blob([serializeExport(data)], { type: 'application/json' });
    downloadBlob(blob, `invoice-generator-backup-${todayISO()}.json`);
    setStatus('Exported all data as JSON.');
  };

  const onImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const result = parseImport(await file.text());
    if (!result.ok) {
      setStatus(`Import failed — ${result.error}`);
      return;
    }
    const count = result.value.invoices.length;
    if (!window.confirm(`Replace all current data with ${count} invoice(s) from “${file.name}”?`)) return;
    persist(result.value, `Imported ${count} invoice(s).`);
    setDraft(initialDraft(result.value));
    setDirty(false);
  };

  const isSaved = data.invoices.some((inv) => inv.id === draft.id);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={28} height={28} />
          <div>
            <h1>Invoice Generator</h1>
            <p className="muted small">Saved in this browser only — nothing is uploaded.</p>
          </div>
        </div>
        <nav className="toolbar" aria-label="Invoice actions">
          <button type="button" className="btn" onClick={onNew}>
            New
          </button>
          <button type="button" className="btn" onClick={() => onDuplicate(draft)}>
            Duplicate
          </button>
          <button type="button" className="btn" onClick={onSave}>
            {dirty || !isSaved ? 'Save' : 'Saved ✓'}
          </button>
          <button type="button" className="btn btn-primary" onClick={onDownloadPdf} disabled={pdfBusy}>
            {pdfBusy ? 'Preparing…' : 'Download PDF'}
          </button>
          <details className="menu">
            <summary className="btn">Data</summary>
            <div className="menu-panel">
              <button type="button" className="btn btn-ghost" onClick={onExport}>
                Export all (JSON)
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => importRef.current?.click()}>
                Import from JSON…
              </button>
            </div>
          </details>
          <input
            ref={importRef}
            className="visually-hidden"
            type="file"
            accept="application/json,.json"
            aria-label="Import data from a JSON file"
            onChange={onImport}
          />
        </nav>
      </header>

      <p className="status" role="status" aria-live="polite">
        {status}
      </p>

      <div className="view-switch" role="tablist" aria-label="Choose view">
        <button type="button" role="tab" aria-selected={view === 'edit'} onClick={() => setView('edit')}>
          Edit
        </button>
        <button type="button" role="tab" aria-selected={view === 'preview'} onClick={() => setView('preview')}>
          Preview
        </button>
      </div>

      <main className="layout" data-view={view}>
        <div className="col-edit">
          <InvoiceForm invoice={draft} clients={data.clients} onChange={editDraft} onStatus={setStatus} />
          <HistoryPanel
            invoices={data.invoices}
            currentId={draft.id}
            onOpen={onOpen}
            onDuplicate={onDuplicate}
            onDelete={onDelete}
          />
        </div>
        <div className="col-preview">
          <div className="preview-sticky">
            <InvoicePreview invoice={draft} />
          </div>
        </div>
      </main>

      <footer className="site-footer muted small">
        Open source · MIT ·{' '}
        <a href="https://github.com/sravanmk/invoice-generator" target="_blank" rel="noreferrer">
          View on GitHub
        </a>
      </footer>
    </div>
  );
}
