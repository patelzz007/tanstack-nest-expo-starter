// Shared fixtures of the export tests: a few invoices and their column definitions. Generic test data, no business
// rule: the engine only sees ids, headers, types and readers.

import type { ExportColumnDefinition } from "../build-document";
import type { DocumentValue } from "../document-value";

export interface Invoice {
  readonly id: string;
  readonly customer: string;
  readonly amount: number;
  readonly paid: boolean;
  readonly issuedAt: number;
  readonly secret: string;
}

export const INVOICES: readonly Invoice[] = [
  { id: "INV-1", customer: "Acme, Inc.", amount: 120.5, paid: true, issuedAt: Date.UTC(2026, 11, 31, 17), secret: "s1" },
  { id: "INV-2", customer: '=HYPERLINK("x")', amount: -5, paid: false, issuedAt: Date.UTC(2027, 0, 1), secret: "s2" },
  { id: "INV-3", customer: "Zeta", amount: 0, paid: false, issuedAt: Date.UTC(2027, 0, 2), secret: "s3" },
];

/** A formatter that marks its output, to tell formatted text from raw values. */
export function amountText(value: DocumentValue): string {
  return value.kind === "number" ? `RM ${value.number.toFixed(2)}` : "";
}

export const INVOICE_COLUMNS: readonly ExportColumnDefinition<Invoice>[] = [
  { id: "id", header: "Invoice", value: (row: Invoice) => row.id, widthHint: 10 },
  { id: "customer", header: "Customer", value: (row: Invoice) => row.customer, headerGroup: ["Party"] },
  {
    id: "amount",
    header: "Amount",
    type: "number",
    value: (row: Invoice) => row.amount,
    format: amountText,
    headerGroup: ["Money"],
  },
  { id: "paid", header: "Paid", type: "boolean", value: (row: Invoice) => row.paid, headerGroup: ["Money"] },
  { id: "issuedAt", header: "Issued", type: "date", value: (row: Invoice) => row.issuedAt },
  { id: "secret", header: "Secret", value: (row: Invoice) => row.secret, visible: false },
];

/** The id of an invoice. */
export function invoiceId(row: Invoice): string {
  return row.id;
}
