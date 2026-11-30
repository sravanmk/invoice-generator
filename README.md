# Invoice Generator

[![tests](https://github.com/sravanmk/invoice-generator/actions/workflows/ci.yml/badge.svg)](https://github.com/sravanmk/invoice-generator/actions/workflows/ci.yml)

Create professional invoices in the browser and download them as PDF. Your business details, clients and invoice history are saved locally — nothing is sent to a server.

**Live demo:** https://sravanmk.github.io/invoice-generator/

## Features

- **From / Bill to details** — name, email, address and tax ID, with an optional logo (PNG/JPEG, downscaled and stored as a data URL).
- **Automatic invoice numbers** — `INV-0001`, `INV-0002`, … The counter never reuses a number, even after you delete the latest invoice. You can still type a custom number.
- **Issue and due dates** — due date defaults to 30 days after issue; duplicating keeps the same payment period.
- **Line items** — description, quantity, unit price and a **tax rate per line**; reorder or remove lines.
- **Discount** — percentage or fixed amount, applied before tax and spread across lines in proportion to their value.
- **12 currencies** — formatted with `Intl.NumberFormat` (USD, EUR, GBP, INR, JPY, …).
- **Notes and payment terms.**
- **Live preview** that mirrors the PDF layout, with an Edit/Preview switch on phones.
- **Clean A4 PDF export** (jsPDF + autotable) with page numbers, multi-page support and a totals summary.
- **Saved invoices** — save, open, duplicate and delete; business details and clients are remembered for next time.
- **Backup** — export everything to a JSON file and import it again (validated field by field before anything is replaced).
- Light and dark themes (follows your system), keyboard and screen-reader friendly labels.

## How totals are calculated

1. Each line: `quantity × unit price`, rounded to 2 decimals.
2. Subtotal: sum of lines.
3. Discount: a percentage of, or fixed amount off, the subtotal (never more than the subtotal).
4. Tax: each line is taxed at its own rate on its share of the discounted subtotal; tax is rounded per line, then summed.
5. Total: subtotal − discount + tax.

Rounding is half-away-from-zero and avoids floating-point surprises (`1.005 → 1.01`).

## Privacy

Everything runs in your browser. Invoices, clients and your business details are kept in `localStorage` on your device and are never uploaded anywhere — there is no backend, no analytics and no account. Clearing your browser data removes them, so use **Data → Export all (JSON)** to keep a backup.

## Tech stack

- [Vite](https://vitejs.dev/) + [React 18](https://react.dev/) + TypeScript (strict)
- [jsPDF](https://github.com/parallax/jsPDF) + [jspdf-autotable](https://github.com/simonbengtsson/jsPDF-AutoTable) for PDF generation (lazy-loaded)
- [Vitest](https://vitest.dev/) for unit tests (totals and rounding, currency formatting, invoice numbering, save/duplicate, JSON import validation and PDF generation)
- GitHub Actions for CI and GitHub Pages deployment

## Getting started

```bash
npm install
npm run dev     # start the dev server
npm test        # run the unit tests
npm run build   # type-check and build to dist/
```

## Known limitations

- PDFs use the standard built-in Helvetica font, which covers Latin-1 characters only. Currency symbols outside that set (e.g. €, ₹) are shown as ISO codes in the PDF (`EUR 1,000.00`), and other unsupported characters are replaced.
- Data lives in one browser; use the JSON export/import to move it between devices.

## License

MIT — see [LICENSE](LICENSE).
