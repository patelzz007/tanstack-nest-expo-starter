import { describe, expect, it } from "vite-plus/test";

import { buildTableDocument } from "../build-document";
import type { CellInput } from "../document-value";
import { JSON_TABLE_FORMAT, JSON_TABLE_VERSION, JsonTableDocumentSchema, writeJsonTable } from "../json-format";
import { createTableDocument, type TableDocument } from "../table-document";
import { INVOICE_COLUMNS, INVOICES, invoiceId } from "./export-fixtures";

/** The fixture invoices as a document, with totals. */
function invoiceDocument(): TableDocument {
  const result = buildTableDocument({
    title: "Invoices",
    columns: INVOICE_COLUMNS,
    scope: "visible",
    content: { kind: "rows", rows: INVOICES.slice(0, 1) },
    rowId: invoiceId,
    totals: { label: "Total", values: new Map<string, CellInput>([["amount", 1]]) },
  });
  if (!result.ok) {
    throw new Error(result.error.message);
  }
  return result.document;
}

describe("writeJsonTable", () => {
  it("writes the versioned envelope with typed values: dates as epoch ms, empty as null", () => {
    const envelope = JsonTableDocumentSchema.parse(
      JSON.parse(writeJsonTable(invoiceDocument(), { values: "raw", formulas: "values" })),
    );
    expect(envelope.format).toBe(JSON_TABLE_FORMAT);
    expect(envelope.version).toBe(JSON_TABLE_VERSION);
    expect(envelope.columns.map((column) => column.type)).toEqual(["text", "text", "number", "boolean", "date"]);
    expect(envelope.rows).toEqual([
      {
        kind: "data",
        id: "INV-1",
        depth: 0,
        values: { id: "INV-1", customer: "Acme, Inc.", amount: 120.5, paid: true, issuedAt: Date.UTC(2026, 11, 31, 17) },
      },
    ]);
    expect(envelope.totals).toEqual({
      label: "Total",
      values: { id: null, customer: null, amount: 1, paid: null, issuedAt: null },
    });
  });

  it("writes formatted values as text columns", () => {
    const envelope = JsonTableDocumentSchema.parse(
      JSON.parse(writeJsonTable(invoiceDocument(), { values: "formatted", formulas: "values" })),
    );
    expect(envelope.columns.every((column) => column.type === "text")).toBe(true);
    expect(envelope.rows.at(0)?.values).toMatchObject({ amount: "RM 120.50", paid: "true" });
  });

  it("keeps formulas as { formula, result } or writes their results; group rows keep their label; ids never reach a prototype", () => {
    const { document } = createTableDocument({
      title: "f",
      columns: [{ id: "__proto__", header: "P", type: "number", widthHint: null, formulas: true }],
      rows: [
        {
          kind: "data",
          id: "r",
          depth: 0,
          cells: [{ value: { kind: "formula", formula: "1+1", result: { kind: "number", number: 2 } }, text: "2" }],
        },
        { kind: "group", label: "G", depth: 1, cells: [] },
      ],
    });
    const kept = writeJsonTable(document, { values: "raw", formulas: "keep" });
    expect(kept).toContain('"__proto__": {\n');
    const parsed = JsonTableDocumentSchema.parse(JSON.parse(kept));
    expect(Object.getPrototypeOf(parsed.rows.at(0)?.values)).toBe(Object.prototype);
    expect(JSON.parse(writeJsonTable(document, { values: "raw", formulas: "values" })).rows).toEqual([
      { kind: "data", id: "r", depth: 0, values: { ["__proto__"]: 2 } },
      { kind: "group", label: "G", depth: 1, values: { ["__proto__"]: null } },
    ]);
  });
});
