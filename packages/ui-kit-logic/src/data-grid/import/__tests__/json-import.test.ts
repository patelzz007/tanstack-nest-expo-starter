import { describe, expect, it } from "vite-plus/test";

import { INVOICE_COLUMNS, INVOICES, invoiceId } from "../../export/__tests__/export-fixtures";
import { buildTableDocument } from "../../export/build-document";
import { JsonTableDocumentSchema, writeJsonTable } from "../../export/json-format";
import { createTableDocument } from "../../export/table-document";
import { jsonImportParser, parseJsonTable } from "../json-import";
import { DEFAULT_IMPORT_LIMITS } from "../parsed-table";
import { memoryFileSource } from "../source-bytes";
import { PARSE_CONTEXT, textSource } from "./import-fixtures";

/** The parse of a JSON text. */
function parse(text: string, limits = DEFAULT_IMPORT_LIMITS): ReturnType<typeof parseJsonTable> {
  return parseJsonTable(new TextEncoder().encode(text), { limits });
}

describe("JSON import: plain records", () => {
  it("reads keys in the order first seen, typed scalars, and empty for missing keys", () => {
    const parsed = parse('[{"name":"Ada","age":36,"ok":true},{"name":null,"city":"KL"}]');
    expect(parsed).toEqual({
      ok: true,
      warnings: [],
      table: {
        headers: ["name", "age", "ok", "city"],
        keys: ["name", "age", "ok", "city"],
        columnTypes: [null, null, null, null],
        rows: [
          {
            sourceRow: 1,
            cells: [
              { kind: "text", text: "Ada" },
              { kind: "number", number: 36 },
              { kind: "boolean", boolean: true },
              { kind: "empty" },
            ],
          },
          { sourceRow: 2, cells: [{ kind: "empty" }, { kind: "empty" }, { kind: "empty" }, { kind: "text", text: "KL" }] },
        ],
      },
    });
  });

  it("keeps nested values as JSON text, with a warning", () => {
    const parsed = parse('[{"tags":["a","b"],"meta":{"x":1}}]');
    expect(parsed.ok && parsed.table.rows.at(0)?.cells).toEqual([
      { kind: "text", text: '["a","b"]' },
      { kind: "text", text: '{"x":1}' },
    ]);
    expect(parsed.ok && parsed.warnings.map((warning) => warning.code)).toEqual(["nested-values-flattened"]);
  });

  it("drops __proto__ keys while parsing, so nothing reaches a prototype", () => {
    const parsed = parse('[{"__proto__":{"polluted":true},"a":1}]');
    expect(parsed.ok && parsed.table.headers).toEqual(["a"]);
    expect(parsed.ok && parsed.warnings.map((warning) => warning.code)).toEqual(["unsafe-key-dropped"]);
    expect(Object.prototype).not.toHaveProperty("polluted");
  });

  it("refuses more columns or rows than the limits", () => {
    expect(parse('[{"a":1,"b":2}]', { ...DEFAULT_IMPORT_LIMITS, maxColumns: 1 })).toMatchObject({
      ok: false,
      error: { code: "too-many-columns" },
    });
    expect(parse('[{"a":1},{"a":2}]', { ...DEFAULT_IMPORT_LIMITS, maxRows: 1 })).toMatchObject({
      ok: false,
      error: { code: "too-many-rows" },
    });
  });

  it("refuses text that is not UTF-8, not JSON, or not a table", () => {
    expect(parseJsonTable(Uint8Array.from([0x5b, 0xff, 0x5d]), PARSE_CONTEXT)).toMatchObject({
      ok: false,
      error: { code: "not-utf8" },
    });
    expect(parse("[{")).toMatchObject({ ok: false, error: { code: "invalid-json" } });
    expect(parse('{"a":1}')).toMatchObject({ ok: false, error: { code: "invalid-json" } });
    expect(parse("[1,2]")).toMatchObject({ ok: false, error: { code: "invalid-json" } });
  });
});

describe("JSON import: the grid's envelope", () => {
  /** The invoices, grouped, with a formula column and totals, written as the grid's JSON. */
  function envelope(): string {
    const built = buildTableDocument({
      title: "Invoices",
      columns: INVOICE_COLUMNS,
      scope: "visible",
      content: {
        kind: "tree",
        nodes: [
          {
            kind: "group",
            label: "All",
            aggregates: new Map([["amount", 115.5]]),
            children: INVOICES.slice(0, 2).map((row) => ({ kind: "row", row })),
          },
        ],
      },
      rowId: invoiceId,
      totals: { label: "Total", values: new Map([["amount", 115.5]]) },
    });
    if (!built.ok) {
      throw new Error(built.error.message);
    }
    return writeJsonTable(built.document, { values: "raw", formulas: "keep" });
  }

  it("reads data rows with the declared column types, and skips group, subtotal and total rows", () => {
    const parsed = parse(envelope());
    expect(parsed.ok && parsed.table.headers).toEqual(["Invoice", "Customer", "Amount", "Paid", "Issued"]);
    expect(parsed.ok && parsed.table.keys).toEqual(["id", "customer", "amount", "paid", "issuedAt"]);
    expect(parsed.ok && parsed.table.columnTypes).toEqual(["text", "text", "number", "boolean", "date"]);
    expect(parsed.ok && parsed.table.rows.map((row) => row.sourceRow)).toEqual([2, 3]);
    expect(parsed.ok && parsed.table.rows.at(0)?.cells.at(4)).toEqual({ kind: "date", epochMs: INVOICES.at(0)?.issuedAt });
    expect(parsed.ok && parsed.warnings).toEqual([
      { code: "summary-rows-skipped", message: "3 group, subtotal or total row(s) were left out." },
    ]);
  });

  it("reads formulas with their results, and missing values as empty", () => {
    const { document } = createTableDocument({
      title: "F",
      columns: [
        { id: "a", header: "A", type: "number", widthHint: null, formulas: true },
        { id: "b", header: "B", type: "date", widthHint: null, formulas: false },
      ],
      rows: [
        {
          kind: "data",
          id: "r",
          depth: 0,
          cells: [
            { value: { kind: "formula", formula: "1+1", result: { kind: "number", number: 2 } }, text: "2" },
            { value: { kind: "empty" }, text: "" },
          ],
        },
      ],
    });
    const json = JsonTableDocumentSchema.parse(JSON.parse(writeJsonTable(document, { values: "raw", formulas: "keep" })));
    const withoutB = json.rows.map((row) => ({
      ...row,
      values: Object.fromEntries(Object.entries(row.values).filter(([key]) => key !== "b")),
    }));
    const parsed = parse(JSON.stringify({ ...json, rows: withoutB }));
    expect(parsed.ok && parsed.table.rows.at(0)?.cells).toEqual([
      { kind: "formula", formula: "1+1", result: { kind: "number", number: 2 } },
      { kind: "empty" },
    ]);
    expect(parsed.ok && parsed.warnings).toEqual([]);
  });
});

describe("jsonImportParser", () => {
  it("reads the file within the byte limit and parses it", async () => {
    const parser = jsonImportParser();
    expect(parser.kind).toBe("json");
    const parsed = await parser.parse(textSource('[{"a":"x"}]'), PARSE_CONTEXT);
    expect(parsed.ok && parsed.table.rows.length).toBe(1);
    const tooBig = await parser.parse(textSource('[{"a":"x"}]'), {
      ...PARSE_CONTEXT,
      limits: { ...DEFAULT_IMPORT_LIMITS, maxBytes: 3 },
    });
    expect(tooBig).toMatchObject({ ok: false, error: { code: "too-large" } });
    expect(memoryFileSource(new Uint8Array(1), "a", "").size).toBe(1);
  });
});
