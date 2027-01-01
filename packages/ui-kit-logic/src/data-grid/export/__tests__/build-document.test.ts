import { describe, expect, it } from "vite-plus/test";

import {
  buildPivotDocument,
  buildTableDocument,
  headerGroupRows,
  isColumnPermitted,
  type BuildTableDocumentRequest,
  type ExportTreeNode,
  type PivotExportMatrix,
} from "../build-document";
import type { CellInput } from "../document-value";
import { MAX_GROUP_DEPTH, type TableDocument } from "../table-document";
import { INVOICE_COLUMNS, INVOICES, invoiceId, type Invoice } from "./export-fixtures";

/** A request over the fixture invoices, with `overrides`. */
function request(overrides: Partial<BuildTableDocumentRequest<Invoice>> = {}): BuildTableDocumentRequest<Invoice> {
  return {
    title: "Invoices",
    columns: INVOICE_COLUMNS,
    scope: "visible",
    content: { kind: "rows", rows: INVOICES },
    rowId: invoiceId,
    ...overrides,
  };
}

/** The document of a request that must build. */
function built(overrides: Partial<BuildTableDocumentRequest<Invoice>> = {}): TableDocument {
  const result = buildTableDocument(request(overrides));
  if (!result.ok) {
    throw new Error(result.error.message);
  }
  return result.document;
}

describe("buildTableDocument: columns", () => {
  it("exports the visible columns, keeping raw values and formatted text side by side", () => {
    const document = built();
    expect(document.columns.map((column) => column.id)).toEqual(["id", "customer", "amount", "paid", "issuedAt"]);
    expect(document.rows.at(0)?.cells.at(2)).toEqual({ value: { kind: "number", number: 120.5 }, text: "RM 120.50" });
    expect(document.rows.at(0)?.cells.at(4)).toEqual({
      value: { kind: "date", epochMs: Date.UTC(2026, 11, 31, 17) },
      text: "2026-12-31T17:00:00.000Z",
    });
    expect(document.columns.at(0)).toEqual({ id: "id", header: "Invoice", type: "text", widthHint: 10, formulas: false });
  });

  it("never leaks a hidden column unless it is explicitly exportable", () => {
    expect(built({ scope: "all-permitted" }).columns.map((column) => column.id)).not.toContain("secret");
    const permitted = INVOICE_COLUMNS.map((column) => (column.id === "secret" ? { ...column, exportable: true } : column));
    expect(built({ scope: "all-permitted", columns: permitted }).columns.map((column) => column.id)).toContain("secret");
    expect(built({ scope: "visible", columns: permitted }).columns.map((column) => column.id)).not.toContain("secret");
  });

  it("leaves out a visible column the consumer forbids", () => {
    const forbidden = INVOICE_COLUMNS.map((column) => (column.id === "amount" ? { ...column, exportable: false } : column));
    expect(built({ columns: forbidden }).columns.map((column) => column.id)).not.toContain("amount");
    expect(isColumnPermitted({ id: "x", header: "X", value: () => null })).toBe(true);
    expect(isColumnPermitted({ id: "x", header: "X", value: () => null, visible: false })).toBe(false);
  });

  it("applies a custom mapping: order, headers, types and readers, and skips what it may not export", () => {
    const result = buildTableDocument(
      request({
        mapping: [
          { columnId: "amount", header: "Total", type: "text", value: (row: Invoice): CellInput => `${String(row.amount)} MYR` },
          { columnId: "id" },
          { columnId: "secret" },
          { columnId: "unknown" },
        ],
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.document.columns.map((column) => [column.id, column.header, column.type])).toEqual([
      ["amount", "Total", "text"],
      ["id", "Invoice", "text"],
    ]);
    expect(result.document.rows.at(0)?.cells.at(0)?.value).toEqual({ kind: "text", text: "120.5 MYR" });
    expect(result.warnings).toEqual([expect.objectContaining({ code: "mapping-column-skipped" })]);
  });

  it("applies a mapping that names only exportable columns without a warning", () => {
    const result = buildTableDocument(request({ mapping: [{ columnId: "paid" }, { columnId: "id" }] }));
    expect(result.ok && result.document.columns.map((column) => column.id)).toEqual(["paid", "id"]);
    expect(result.ok && result.warnings).toEqual([]);
  });

  it("builds header groups from the column paths", () => {
    expect(built().headerGroups).toEqual([
      [
        { label: "", span: 1 },
        { label: "Party", span: 1 },
        { label: "Money", span: 2 },
        { label: "", span: 1 },
      ],
    ]);
    expect(headerGroupRows([["A", "x"], ["A", "y"], ["B"], []])).toEqual([
      [
        { label: "A", span: 2 },
        { label: "B", span: 1 },
        { label: "", span: 1 },
      ],
      [
        { label: "x", span: 1 },
        { label: "y", span: 1 },
        { label: "", span: 1 },
        { label: "", span: 1 },
      ],
    ]);
    expect(headerGroupRows([[], []])).toEqual([]);
  });

  it("fails as a value when no column is left, and throws for duplicate column ids", () => {
    expect(buildTableDocument(request({ columns: [] }))).toEqual({
      ok: false,
      error: expect.objectContaining({ code: "no-columns" }),
    });
    const first = INVOICE_COLUMNS.at(0);
    expect(first).toBeDefined();
    if (first === undefined) {
      return;
    }
    expect(() => buildTableDocument(request({ columns: [...INVOICE_COLUMNS, { ...first, visible: false }] }))).toThrow(
      'Two columns have the id "id"',
    );
  });
});

describe("buildTableDocument: rows", () => {
  it("throws when two rows share an id", () => {
    expect(() => built({ content: { kind: "rows", rows: [...INVOICES, ...INVOICES] } })).toThrow(
      'Two rows have the id "INV-1", "INV-2", "INV-3"',
    );
  });

  it("writes an outline's records at their depths, in order, each by its own id", () => {
    const [first, second, third] = INVOICES;
    if (first === undefined || second === undefined || third === undefined) throw new Error("three invoices");
    const document = built({
      content: {
        kind: "outline",
        rows: [
          { row: first, depth: 0 },
          { row: second, depth: 1 },
          { row: third, depth: 2 },
        ],
      },
    });
    expect(document.rows.map((row) => (row.kind === "data" ? [row.id, row.depth] : [row.kind, row.depth]))).toEqual([
      ["INV-1", 0],
      ["INV-2", 1],
      ["INV-3", 2],
    ]);
  });

  it("writes totals through the column formatters", () => {
    const document = built({ totals: { label: "Total", values: new Map<string, CellInput>([["amount", 115.5]]) } });
    expect(document.totals?.label).toBe("Total");
    expect(document.totals?.cells.at(2)).toEqual({ value: { kind: "number", number: 115.5 }, text: "RM 115.50" });
    expect(document.totals?.cells.at(0)).toEqual({ value: { kind: "empty" }, text: "" });
  });

  it("flattens a group tree: group headers, rows at their depth, subtotals below, aggregates on the header when asked", () => {
    const [first, second, third] = INVOICES;
    if (first === undefined || second === undefined || third === undefined) {
      throw new Error("fixtures");
    }
    const tree: ExportTreeNode<Invoice>[] = [
      {
        kind: "group",
        label: "Unpaid",
        aggregates: new Map<string, CellInput>([["amount", -5]]),
        children: [
          {
            kind: "group",
            label: "January",
            aggregates: new Map<string, CellInput>([["amount", -5]]),
            aggregatesAt: "header",
            children: [
              { kind: "row", row: second },
              { kind: "row", row: third },
            ],
          },
        ],
      },
      { kind: "group", label: "Paid", children: [{ kind: "row", row: first }] },
    ];
    const document = built({ content: { kind: "tree", nodes: tree } });
    expect(document.rows.map((row) => [row.kind, row.depth, row.kind === "data" ? row.id : row.label])).toEqual([
      ["group", 0, "Unpaid"],
      ["group", 1, "January"],
      ["data", 2, "INV-2"],
      ["data", 2, "INV-3"],
      ["subtotal", 0, "Unpaid"],
      ["group", 0, "Paid"],
      ["data", 1, "INV-1"],
    ]);
    expect(document.rows.at(1)?.cells.at(2)?.text).toBe("RM -5.00");
    expect(document.rows.at(0)?.cells.at(2)?.text).toBe("");
    expect(document.rows.at(4)?.cells.at(2)?.text).toBe("RM -5.00");
  });

  it("refuses a tree that nests deeper than the bound, without recursing", () => {
    let node: ExportTreeNode<Invoice> = { kind: "group", label: "leaf", children: [] };
    for (let level = 0; level < MAX_GROUP_DEPTH + 5; level += 1) {
      node = { kind: "group", label: `level ${String(level)}`, children: [node] };
    }
    expect(buildTableDocument(request({ content: { kind: "tree", nodes: [node] } }))).toEqual({
      ok: false,
      error: expect.objectContaining({ code: "tree-too-deep" }),
    });
  });
});

describe("buildPivotDocument", () => {
  const matrix: PivotExportMatrix = {
    title: "Sales by region",
    rowHeaders: ["Region", "Store"],
    columns: [
      { id: "2026-q1", path: ["2026", "Q1"] },
      { id: "2026-q2", path: ["2026", "Q2"] },
      { id: "2027-q1", path: ["2027", "Q1"] },
      { id: "flat", path: [] },
    ],
    valueType: "number",
    rows: [
      { kind: "data", id: "north-a", labels: ["North", "A"], values: [1, 2, 3, 4] },
      { kind: "subtotal", id: "north", labels: ["North"], values: [1, 2, 3, 4], depth: 1 },
    ],
    totals: { label: "Grand total", values: [1, 2, 3, 4] },
    format: (value) => (value.kind === "number" ? `#${String(value.number)}` : "-"),
  };

  it("turns a matrix into label columns, value columns under header groups, subtotals and a grand total", () => {
    const result = buildPivotDocument(matrix);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const { document } = result;
    expect(document.columns.map((column) => [column.id, column.header, column.type])).toEqual([
      ["pivot-row-1", "Region", "text"],
      ["pivot-row-2", "Store", "text"],
      ["2026-q1", "Q1", "number"],
      ["2026-q2", "Q2", "number"],
      ["2027-q1", "Q1", "number"],
      ["flat", "flat", "number"],
    ]);
    expect(document.headerGroups).toEqual([
      [
        { label: "", span: 2 },
        { label: "2026", span: 2 },
        { label: "2027", span: 1 },
        { label: "", span: 1 },
      ],
    ]);
    expect(document.rows.at(0)?.cells.map((cell) => cell.text)).toEqual(["North", "A", "#1", "#2", "#3", "#4"]);
    expect(document.rows.at(1)).toMatchObject({ kind: "subtotal", label: "North", depth: 1 });
    expect(document.rows.at(1)?.cells.at(1)).toEqual({ value: { kind: "empty" }, text: "" });
    expect(document.totals?.cells.map((cell) => cell.text)).toEqual(["Grand total", "", "#1", "#2", "#3", "#4"]);
  });

  it("uses the default text and no totals when none are given, and fails without value columns", () => {
    const plain = buildPivotDocument({ ...matrix, format: undefined, totals: undefined, columns: [{ id: "v", path: ["V"] }] });
    expect(plain.ok && plain.document.rows.at(0)?.cells.at(2)?.text).toBe("1");
    expect(plain.ok && plain.document.totals).toBeNull();
    expect(plain.ok && plain.document.headerGroups).toEqual([]);
    expect(buildPivotDocument({ ...matrix, columns: [] })).toEqual({
      ok: false,
      error: expect.objectContaining({ code: "no-columns" }),
    });
  });
});
