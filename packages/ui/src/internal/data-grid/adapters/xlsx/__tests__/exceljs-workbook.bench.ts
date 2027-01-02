// Benchmark of the XLSX export through the real ExcelJS (answer 46, spec §5.11): 10,000 records of ten typed columns,
// from the export's table document to the bytes of the file. Results in docs/data-grid/PERFORMANCE.md.

import {
  createTableDocument,
  xlsxExportWriter,
  type DocumentColumn,
  type DocumentRow,
  type DocumentValue,
  type TableDocument,
} from "@repo/ui-kit-logic";
import { describe } from "vite-plus/test";

import { benchmark } from "../../../../../../test/bench";
import { createExcelJsWorkbookWriter } from "../exceljs-workbook";

const ROWS = 10_000;
const STARTED = Date.UTC(2026, 0, 1);
const COLUMNS: readonly DocumentColumn[] = [
  { id: "id", header: "Id", type: "text", widthHint: 12, formulas: false },
  { id: "name", header: "Name", type: "text", widthHint: 24, formulas: false },
  { id: "region", header: "Region", type: "text", widthHint: null, formulas: false },
  { id: "status", header: "Status", type: "text", widthHint: null, formulas: false },
  { id: "amount", header: "Amount", type: "number", widthHint: null, formulas: false },
  { id: "quantity", header: "Quantity", type: "number", widthHint: null, formulas: false },
  { id: "score", header: "Score", type: "number", widthHint: null, formulas: false },
  { id: "active", header: "Active", type: "boolean", widthHint: null, formulas: false },
  { id: "created", header: "Created", type: "date", widthHint: null, formulas: false },
  { id: "total", header: "Total", type: "number", widthHint: null, formulas: true },
];
const REGIONS = ["APAC", "EMEA", "NA", "LATAM"];

/** Record `index` as the document's data row. */
function row(index: number): DocumentRow {
  const values: readonly DocumentValue[] = [
    { kind: "text", text: `R-${String(index).padStart(7, "0")}` },
    { kind: "text", text: `Customer ${String(index % 997)}` },
    { kind: "text", text: REGIONS.at(index % REGIONS.length) ?? "APAC" },
    { kind: "text", text: index % 3 === 0 ? "CLOSED" : "ACTIVE" },
    { kind: "number", number: (index * 37) % 100_000 },
    { kind: "number", number: 1 + (index % 500) },
    index % 10 === 0 ? { kind: "empty" } : { kind: "number", number: (index % 1000) / 10 },
    { kind: "boolean", boolean: index % 2 === 0 },
    { kind: "date", epochMs: STARTED + index * 60_000 },
    { kind: "formula", formula: `E${String(index + 2)}*F${String(index + 2)}`, result: { kind: "number", number: 0 } },
  ];
  return { kind: "data", id: String(index), depth: 0, cells: values.map((value: DocumentValue) => ({ value, text: "" })) };
}

/** The export's document of `ROWS` records. */
function document(): TableDocument {
  return createTableDocument({
    title: "Records",
    columns: COLUMNS,
    rows: Array.from({ length: ROWS }, (_, index: number) => row(index)),
  }).document;
}

describe(`XLSX export (ExcelJS), ${String(ROWS)} rows × ${String(COLUMNS.length)} columns`, () => {
  const records = document();
  const writer = xlsxExportWriter(createExcelJsWorkbookWriter());

  benchmark("write the file (values and formulas)", async () => {
    await writer.write(records, { values: "raw", formulas: "keep", timeZone: "Asia/Kuala_Lumpur" });
  });
});
