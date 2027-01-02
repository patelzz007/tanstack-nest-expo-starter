import { describe, expect, it } from "vite-plus/test";

import { CsvParseOptionsSchema, CsvWriteOptionsSchema } from "../../csv/csv-options";
import { parseCsv } from "../../csv/csv-parser";
import type { ExportWriteOptions } from "../../ports/export-ports";
import { CSV_MEDIA_TYPE, csvExportWriter, writeCsvTable } from "../csv-export-writer";
import { createTableDocument, type DocumentCell, type TableDocument } from "../table-document";

const RAW: ExportWriteOptions = { values: "raw", formulas: "keep", timeZone: "UTC" };
const FORMATTED: ExportWriteOptions = { values: "formatted", formulas: "values", timeZone: "UTC" };

/** A cell with a value and its text. */
function cell(value: DocumentCell["value"], text: string): DocumentCell {
  return { value, text };
}

/** A document with every value kind, a group, a subtotal, totals and a header group. */
function document(): TableDocument {
  return createTableDocument({
    title: "Invoices",
    columns: [
      { id: "name", header: "Name", type: "text", widthHint: null, formulas: false },
      { id: "amount", header: "Amount", type: "number", widthHint: null, formulas: true },
      { id: "paid", header: "Paid", type: "boolean", widthHint: null, formulas: false },
      { id: "issued", header: "Issued", type: "date", widthHint: null, formulas: false },
    ],
    headerGroups: [
      [
        { label: "Who", span: 1 },
        { label: "What", span: 3 },
      ],
    ],
    rows: [
      { kind: "group", depth: 0, label: "Acme", cells: [] },
      {
        kind: "data",
        id: "a",
        depth: 1,
        cells: [
          cell({ kind: "text", text: '=HYPERLINK("x")' }, '=HYPERLINK("x")'),
          cell({ kind: "formula", formula: "B1*2", result: { kind: "number", number: -5 } }, "RM -5.00"),
          cell({ kind: "boolean", boolean: true }, "Yes"),
          cell({ kind: "date", epochMs: Date.UTC(2026, 11, 31, 17) }, "1 Jan 2027, 1:00 am"),
        ],
      },
      { kind: "data", id: "b", depth: 1, cells: [cell({ kind: "empty" }, "")] },
      { kind: "subtotal", depth: 0, label: "Acme total", cells: [] },
    ],
    totals: { label: "Total", cells: [] },
  }).document;
}

describe("writeCsvTable", () => {
  it("writes the header and the data rows, typed, with dates in UTC, formula results and guarded text", () => {
    const { text, warnings } = writeCsvTable(document(), RAW);
    expect(text).toBe('\uFEFFName,Amount,Paid,Issued\r\n"\'=HYPERLINK(""x"")",-5,true,2026-12-31T17:00:00.000Z\r\n,,,');
    expect(warnings.map((warning) => warning.code)).toEqual(["header-group-dropped", "summary-rows-skipped"]);
    expect(warnings.at(1)?.message).toContain("3 group, subtotal or total row(s)");
  });

  it("writes the text a person reads when asked for formatted values", () => {
    const { text } = writeCsvTable(document(), FORMATTED, CsvWriteOptionsSchema.parse({ delimiter: ";", newline: "\n" }));
    expect(text).toBe('Name;Amount;Paid;Issued\n"\'=HYPERLINK(""x"")";RM -5.00;Yes;1 Jan 2027, 1:00 am\n;;;');
  });

  it("warns about nothing when the document is flat", () => {
    const flat = createTableDocument({
      title: "T",
      columns: [{ id: "a", header: "A", type: "number", widthHint: null, formulas: false }],
      rows: [{ kind: "data", id: "r", depth: 0, cells: [cell({ kind: "number", number: 1 }, "1")] }],
    }).document;
    expect(writeCsvTable(flat, RAW)).toEqual({ text: "\uFEFFA\r\n1", warnings: [] });
  });
});

describe("csvExportWriter", () => {
  it("is the CSV writer of the export port, and its bytes read back through the CSV parser", async () => {
    const writer = csvExportWriter();
    expect([writer.format, writer.mediaType, writer.extension]).toEqual(["csv", CSV_MEDIA_TYPE, "csv"]);
    const { bytes, warnings } = await writer.write(document(), RAW);
    const parsed = parseCsv(new TextDecoder().decode(bytes), CsvParseOptionsSchema.parse({ header: true }));
    expect(parsed.rows.map((row) => row.fields)).toEqual([
      ['\'=HYPERLINK("x")', "-5", "true", "2026-12-31T17:00:00.000Z"],
      ["", "", "", ""],
    ]);
    expect(warnings).toHaveLength(2);
  });
});
