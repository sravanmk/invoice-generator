import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Invoice, Party } from '../types';
import { formatDate } from './dates';
import { calculateTotals, formatMoneyForPdf, formatPercent } from './money';

type RGB = [number, number, number];

const BRAND: RGB = [47, 91, 211];
const INK: RGB = [29, 34, 48];
const MUTED: RGB = [107, 114, 128];
const RULE: RGB = [227, 230, 238];
const ZEBRA: RGB = [247, 248, 251];
const GRAND: RGB = [238, 242, 253];

const MARGIN = 48;

const REPLACEMENTS: Record<string, string> = {
  '–': '-', '—': '-', '−': '-',
  '‘': "'", '’': "'", '“': '"', '”': '"',
  '…': '...', '•': '-', ' ': ' ', ' ': ' ', ' ': ' ',
};

/**
 * The built-in PDF fonts only cover Latin-1. Map common typographic
 * characters to ASCII and replace anything else that can't be drawn.
 */
export function pdfSafe(text: string): string {
  return [...text]
    .map((ch) => REPLACEMENTS[ch] ?? (ch.charCodeAt(0) <= 0xff ? ch : '?'))
    .join('');
}

/** A safe download filename, e.g. "INV-0001 Example Client Ltd.pdf". */
export function pdfFilename(invoice: Pick<Invoice, 'number' | 'to'>): string {
  const base = [invoice.number, invoice.to.name]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
    .slice(0, 100);
  return `${base || 'invoice'}.pdf`;
}

function imageFormat(dataUrl: string): 'PNG' | 'JPEG' | null {
  if (dataUrl.startsWith('data:image/png')) return 'PNG';
  if (dataUrl.startsWith('data:image/jpeg')) return 'JPEG';
  return null;
}

export function buildInvoicePdf(invoice: Invoice): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const contentW = W - MARGIN * 2;
  const totals = calculateTotals(invoice.items, invoice.discount);
  const money = (n: number) => formatMoneyForPdf(n, invoice.currency);
  const s = pdfSafe;

  doc.setProperties({
    title: s(`Invoice ${invoice.number}`),
    subject: s(`Invoice ${invoice.number} for ${invoice.to.name}`),
    author: s(invoice.from.name),
    creator: 'Invoice Generator',
  });
  doc.setLineHeightFactor(1.35);

  const color = (c: RGB) => doc.setTextColor(c[0], c[1], c[2]);
  const font = (size: number, style: 'normal' | 'bold' = 'normal', c: RGB = INK) => {
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    color(c);
  };
  // jsPDF ignores charSpace when right-aligning, so measure it ourselves.
  const spaced = (text: string, x: number, y: number, charSpace: number, align: 'left' | 'right') => {
    const width = doc.getTextWidth(text) + charSpace * text.length;
    doc.text(text, align === 'right' ? x - width : x, y, { charSpace });
  };
  const label = (text: string, x: number, y: number, align: 'left' | 'right' = 'left') => {
    font(7.5, 'bold', MUTED);
    spaced(text.toUpperCase(), x, y, 0.6, align);
  };
  const lineHeight = (size: number) => size * 1.35;

  // ---------- header ----------
  let y = MARGIN;
  let headerBottom = y + 40;
  const fmt = invoice.logo ? imageFormat(invoice.logo) : null;
  let logoDrawn = false;
  if (invoice.logo && fmt) {
    try {
      const props = doc.getImageProperties(invoice.logo);
      const scale = Math.min(160 / props.width, 64 / props.height);
      const w = props.width * scale;
      const h = props.height * scale;
      doc.addImage(invoice.logo, fmt, MARGIN, y, w, h);
      headerBottom = Math.max(headerBottom, y + h);
      logoDrawn = true;
    } catch {
      logoDrawn = false;
    }
  }
  if (!logoDrawn && invoice.from.name) {
    font(16, 'bold');
    doc.text(s(invoice.from.name), MARGIN, y + 16, { maxWidth: contentW / 2 });
  }

  font(24, 'bold', BRAND);
  spaced('INVOICE', W - MARGIN, y + 20, 2, 'right');
  font(10, 'bold', MUTED);
  doc.text(s(invoice.number), W - MARGIN, y + 36, { align: 'right' });

  y = headerBottom + 16;
  doc.setDrawColor(BRAND[0], BRAND[1], BRAND[2]);
  doc.setLineWidth(3);
  doc.line(MARGIN, y, W - MARGIN, y);

  // ---------- parties + meta ----------
  y += 28;
  const colW = (contentW - 32) / 3;
  const partyBlock = (title: string, party: Party, x: number): number => {
    label(title, x, y);
    let py = y + 15;
    font(10, 'bold');
    const nameLines = doc.splitTextToSize(s(party.name || '-'), colW) as string[];
    doc.text(nameLines, x, py);
    py += nameLines.length * lineHeight(10);
    font(9.5);
    for (const text of [party.address, party.email, party.taxId]) {
      if (!text.trim()) continue;
      const lines = doc.splitTextToSize(s(text), colW) as string[];
      doc.text(lines, x, py);
      py += lines.length * lineHeight(9.5);
    }
    return py;
  };
  const fromBottom = partyBlock('From', invoice.from, MARGIN);
  const toBottom = partyBlock('Bill to', invoice.to, MARGIN + colW + 16);

  const right = W - MARGIN;
  let my = y;
  const meta: [string, string, boolean][] = [
    ['Issue date', formatDate(invoice.issueDate), false],
    ['Due date', formatDate(invoice.dueDate), false],
    ['Amount due', money(totals.total), true],
  ];
  for (const [k, v, strong] of meta) {
    label(k, right, my, 'right');
    font(10, strong ? 'bold' : 'normal');
    doc.text(s(v), right, my + 14, { align: 'right' });
    my += 34;
  }

  y = Math.max(fromBottom, toBottom, my - 10) + 18;

  // ---------- line items ----------
  const rows = invoice.items
    .map((it, i) => ({ it, line: totals.lines[i] }))
    .filter(({ it }) => it.description.trim() || it.unitPrice !== 0)
    .map(({ it, line }) => [
      s(it.description),
      String(it.quantity),
      money(it.unitPrice),
      formatPercent(it.taxRate),
      money(line.net),
    ]);

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: MARGIN + 20 },
    head: [['DESCRIPTION', 'QTY', 'UNIT PRICE', 'TAX', 'AMOUNT']],
    body: rows.length ? rows : [[{ content: 'No line items', colSpan: 5, styles: { halign: 'center', textColor: MUTED } }]],
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 9.5,
      textColor: INK,
      cellPadding: { top: 7, bottom: 7, left: 8, right: 8 },
      lineColor: RULE,
      lineWidth: { bottom: 0.75 },
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: BRAND,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      lineWidth: 0,
    },
    alternateRowStyles: { fillColor: ZEBRA },
    columnStyles: {
      0: { cellWidth: 'auto' },
      1: { halign: 'right', cellWidth: 44 },
      2: { halign: 'right', cellWidth: 84 },
      3: { halign: 'right', cellWidth: 48 },
      4: { halign: 'right', cellWidth: 92 },
    },
    didParseCell: (data) => {
      if (data.section === 'head' && data.column.index > 0) data.cell.styles.halign = 'right';
    },
  });

  // jspdf-autotable stores the final cursor on the document.
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 18;

  const ensureSpace = (needed: number) => {
    if (y + needed > H - MARGIN - 20) {
      doc.addPage();
      y = MARGIN;
    }
  };

  // ---------- totals ----------
  const boxW = 220;
  const boxX = W - MARGIN - boxW;
  const totalRows: [string, string][] = [['Subtotal', money(totals.subtotal)]];
  if (totals.discount > 0) {
    const pct = invoice.discount.type === 'percent' ? ` (${formatPercent(invoice.discount.value)})` : '';
    totalRows.push([`Discount${pct}`, `-${money(totals.discount)}`]);
  }
  totalRows.push(['Tax', money(totals.tax)]);
  ensureSpace(totalRows.length * 18 + 40);

  for (const [k, v] of totalRows) {
    font(9.5, 'normal', MUTED);
    doc.text(k, boxX + 10, y);
    font(9.5, 'normal');
    doc.text(s(v), W - MARGIN - 10, y, { align: 'right' });
    y += 18;
  }
  doc.setFillColor(GRAND[0], GRAND[1], GRAND[2]);
  doc.roundedRect(boxX, y - 4, boxW, 30, 3, 3, 'F');
  font(11.5, 'bold');
  doc.text(`Total (${invoice.currency})`, boxX + 10, y + 15);
  doc.text(s(money(totals.total)), W - MARGIN - 10, y + 15, { align: 'right' });
  y += 56;

  // ---------- notes / terms ----------
  const sections: [string, string][] = [
    ['Notes', invoice.notes],
    ['Payment terms', invoice.terms],
  ].filter(([, text]) => text.trim()) as [string, string][];

  if (sections.length) {
    ensureSpace(40);
    doc.setDrawColor(RULE[0], RULE[1], RULE[2]);
    doc.setLineWidth(0.75);
    doc.line(MARGIN, y - 14, W - MARGIN, y - 14);
    for (const [title, text] of sections) {
      ensureSpace(32);
      label(title, MARGIN, y);
      y += 14;
      font(9.5);
      const lines = doc.splitTextToSize(s(text), contentW) as string[];
      for (const line of lines) {
        ensureSpace(lineHeight(9.5));
        doc.text(line, MARGIN, y);
        y += lineHeight(9.5);
      }
      y += 12;
    }
  }

  // ---------- footer on every page ----------
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    font(8, 'normal', MUTED);
    const left = s([invoice.from.name, invoice.number].filter(Boolean).join('  |  '));
    doc.text(left, MARGIN, H - MARGIN / 2 - 4);
    doc.text(`Page ${p} of ${pages}`, W - MARGIN, H - MARGIN / 2 - 4, { align: 'right' });
  }

  return doc;
}

export function downloadInvoicePdf(invoice: Invoice): void {
  buildInvoicePdf(invoice).save(pdfFilename(invoice));
}
