# Data grid: import and export

## Purpose

People take grid data out to share, print or edit it elsewhere, and bring data back in. This engine turns grid rows into JSON, XLSX, PDF and CSV files that are safe to open. It also reads JSON, XLSX (and CSV) files back as validated records. A bad row gives the person a row number and a reason, never a silent loss.

## Scope

- **Export:**
  - **Rows:** the current page, the selected rows, or every matching row. Every matching row is written by the consumer's server export (answer 38); the grid never fetches all rows itself.
  - **Columns:** the visible columns, or every permitted column.
  - **Values and formulas:** raw or formatted values; formulas kept as formulas, or written as their values.
  - **Shapes:** grouped (a tree with group and subtotal rows) and pivot (a matrix with header groups) exports, custom column mappings, and totals.
- **Import:**
  - **Steps:** content sniffing, limits, a preview with inferred types and a suggested column mapping, then per-row validation with the consumer's Zod schema and duplicate keys.
  - **Errors:** row-level errors, with a downloadable error report.
  - **Running:** progress, cancel, retry, and partial or atomic commits.
- **Formats here:** JSON (the grid's versioned envelope, or a plain array of objects), XLSX (ExcelJS, web only), PDF (jsPDF and jspdf-autotable, with a plain-text fallback) and CSV (the CSV module, through the same ports; see [CSV](#csv)).
- **Out of scope:** the old `packages/ui/src/lib/table/export.ts` and the legacy DataTable's export menu, deleted in plan 13.6. The new `DataTable` exports and imports through `exporting()` and `importing()` (see [In the DataTable](#in-the-datatable)).

## Architecture

DDD with hexagonal ports and selective CQRS:

```
packages/ui-kit-logic/src/data-grid/
  export/   table document · build-document (scopes, mapping, tree, pivot) · document-value · text-safety
            json-format · excel-dates · workbook-model · pdf-layout · export-writers · export-command
  import/   parsed-table (limits) · file-sniff · source-bytes · json-import · workbook-import
            type-inference · column-mapping · row-validation · error-report · import-pipeline
  ports/    export-ports (FileSink, PdfRenderer, WorkbookWriter, TableExportWriter, ServerExport)
            import-ports (FileSource, ImportRecordParser, WorkbookReader, ImportCommitter)
packages/ui-kit-logic/src/pdf/table-pdf.ts           PdfRenderer adapter (jsPDF, dynamic import)
packages/ui/src/internal/data-grid/adapters/
  xlsx/exceljs-workbook.ts                           WorkbookWriter + WorkbookReader (ExcelJS, dynamic import)
  files/browser-files.ts                             FileSink (download) + FileSource (File.slice)
  import/                                            Web Worker host (ImportRecordParser) and worker adapter
```

- **The table document** is the model at the centre of export. It holds typed cells: empty, text, number, boolean, a date as epoch milliseconds, or a formula with its cached result. It also holds each cell's display text, columns, header groups, group and subtotal rows, totals and the page setup.
  - **Invariants:** duplicate column or row ids throw, through Phase 1's `assertUniqueGridColumnIds` and `assertUniqueGridRowIds`; duplicate import field ids throw too. Everything else is repaired with a warning (answer 7): ragged rows are fitted, depths clamped, and bad width hints, header groups and page setups dropped.
- **Commands and queries:**
  - **Export:** `executeExport(command, context)` handles the `export` command and returns an `ExportOutcome`.
  - **Import:** `previewImport` is the read side. `runImport(command, …)` handles `run-import` and returns an `ImportResult`. `retryImport(pending, …)` commits a failed batch again.
  - Every failure, including a cancel, is a value, never a throw.
- **Ports:** the use cases depend only on the ports. No library type crosses them.
  - jsPDF is drawn behind `PdfRenderer`. ExcelJS is behind `WorkbookWriter` and `WorkbookReader`. The browser is behind `FileSink` and `FileSource`. The Web Worker is behind `ImportRecordParser`. The consumer's API is behind `ServerExport` and `ImportCommitter`.
- **Dates:** dates are instants in epoch ms.
  - An XLSX date is a 1900-system serial for the wall clock in the export's zone (`timeZone`, the viewer's), including Excel's 1900 leap-year bug.
  - On import, a serial is read back through the import's zone. An ISO text with `Z` or an offset is read exactly; one without an offset is read as a wall clock in that zone.

## Responsibilities

| Piece                                      | Owns                                                                                                                                                                  | Never                                      |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `buildTableDocument`, `buildPivotDocument` | Column scope, permission (`exportable ?? visible ?? true`), custom mapping, iterative tree walk (depth ≤ 32), header groups, totals                                   | Fetches rows or formats values itself      |
| `text-safety`                              | XML-unsafe characters, unsafe-formula detection, safe file names                                                                                                      | Rewrites numbers, dates or marked formulas |
| `workbook-model`                           | XLSX security rules: guard (`guardFormulaText`, the grid's one formula guard, shared with CSV), clean, cap at 32,767, formulas only where marked and safe, date range | Calls ExcelJS                              |
| `pdf-layout` + `table-pdf`                 | Repeated headers, wrapped cells, rows kept whole, group/subtotal styling, totals on the last page, page numbers                                                       | Embeds a font the consumer did not give    |
| `executeExport`                            | Resolves rows by scope, builds, writes, saves; sends only permitted column ids to the server; rebuilds server rows through the grid's column definitions              | Returns the grid state                     |
| `parseImportFile`                          | Limits, sniffing (bytes win over the name and media type), parser choice, re-checking a worker's answer                                                               | Trusts a file's name or type               |
| `runImport`                                | Mapping check, coercion, the consumer's schema, duplicates, atomic and partial commits, retry                                                                         | Evaluates a formula                        |

## How to use

The adapters are internal to `packages/ui` (the grid components wire them in; `@repo/ui` does not export `internal/`), so the snippets import them as a component inside the package would.

Export from a grid:

```ts
import { executeExport, jsonExportWriter, xlsxExportWriter, pdfExportWriter } from "@repo/ui-kit-logic";
// Its own entry, kept out of the package root so the phone never bundles jsPDF (ADR-0042).
import { createTablePdfRenderer } from "@repo/ui-kit-logic/table-pdf";

import { browserDownloadSink } from "../internal/data-grid/adapters/files/browser-files";
import { createExcelJsWorkbookWriter } from "../internal/data-grid/adapters/xlsx/exceljs-workbook";

const outcome = await executeExport(
  { kind: "export", format: "xlsx", rows: { kind: "selected", rowIds: [...selected] }, columns: "visible", values: "raw" },
  {
    title: "Invoices",
    columns, // ExportColumnDefinition<Invoice>[]: id, header, type, value(row), format?, visible?, exportable?
    rowId: (row) => row.id,
    currentPage: { kind: "rows", rows: page.rows }, // or { kind: "tree", nodes } for a grouped page
    loadedRows: loaded,
    query, // passed to serverExport for "all-matching"
    serverExport, // the consumer's API call; gets only permitted column ids
    writers: [jsonExportWriter(), xlsxExportWriter(createExcelJsWorkbookWriter()), pdfExportWriter(createTablePdfRenderer())],
    sink: browserDownloadSink(),
    timeZone: viewerTimeZone,
    signal,
  },
);
if (!outcome.ok) showError(outcome.error.message);
else if (outcome.warnings.length > 0) showWarnings(outcome.warnings);
```

Import into a grid:

```ts
import {
  parseImportFile,
  previewImport,
  runImport,
  buildImportErrorReport,
  jsonExportWriter,
  workbookImportParser,
  jsonImportParser,
} from "@repo/ui-kit-logic";

import { browserFileSource } from "../internal/data-grid/adapters/files/browser-files";
import { workerImportParser } from "../internal/data-grid/adapters/import/worker-import-parser";

const parsed = await parseImportFile(browserFileSource(file), {
  parsers: [workerImportParser("xlsx"), workerImportParser("json")], // or jsonImportParser() on the page
  limits: { maxRows: 50_000 }, // defaults: 100 MB, 500,000 rows, 1,000 columns
  timeZone: viewerTimeZone,
  signal,
  onProgress,
});
if (!parsed.ok) return showError(parsed.error.message);

const preview = previewImport(parsed.table, fields); // sample, inferred types, suggested mapping
const result = await runImport(
  { kind: "run-import", mapping: editedMapping, mode: "atomic" },
  parsed.table,
  { fields, schema: ContactSchema, keyFields: ["email"], existingKeys, number: { decimal: "," }, timeZone: viewerTimeZone },
  committer, // ImportCommitter<Contact>: the API saves (and re-validates)
  { signal, onProgress },
);
if (result.kind === "failed" && result.retry !== null) offerRetry(() => retryImport(result.retry, committer));
if (result.kind === "rejected" || (result.kind === "committed" && result.errors.length > 0)) {
  offerDownload(buildImportErrorReport(parsed.table, result.errors)); // any export writer writes it
}
```

## How not to use

- Don't build files from grid rows by hand. Go through the table document so the security rules apply.
- Don't mark a column `formulas: true` unless its formulas are yours. User-typed text that starts with `=` is text, and it is guarded.
- Don't put a hidden column into an export by making it `visible`. Set `exportable: true` deliberately, and only for what the person may see.
- Don't fetch every row on the client for "all matching". Supply `serverExport`.
- Don't trust `file.type` or the extension. `parseImportFile` sniffs the bytes, so pass every file through it.
- Don't skip the API's own validation. The consumer's Zod schema helps the person; the server still decides.
- Don't evaluate imported formulas. They come with their cached results.

## Dependencies

- `zod`.
- `jspdf` and `jspdf-autotable` (ui-kit-logic), loaded by dynamic `import()` only when a PDF is drawn. The adapter is
  its own entry, `@repo/ui-kit-logic/table-pdf`, so the phone never bundles it. jsPDF's optional renderers (`canvg`,
  `dompurify`, `html2canvas`) are never installed, so a web build that reaches jsPDF must list them in
  `build.rolldownOptions.external`; `apps/web` and `apps/admin` do. The dev server resolves every import of the
  pre-bundled jsPDF when it serves it, so there the same three would answer 500 on the first PDF (and vite+'s console
  forwarding would echo the error in a loop). Both apps' Vite configs therefore add a dev-only plugin,
  `jspdf-optional-renderers`, that resolves each to a virtual module which throws only when imported; jsPDF imports
  them only inside `.html()` and SVG drawing, which the grid never calls. jsPDF's ES build imports no `core-js`, so it
  needs no stand-in; its override only keeps it uninstalled.
- `exceljs` (ui, web only), loaded by dynamic `import()` on the first write or read.
- `fast-check` (dev).
- The CSV module (`ui-kit-logic/src/data-grid/csv/`) for delimited text.

## Examples

- **Grouped export:** `content: { kind: "tree", nodes: [{ kind: "group", label: "Region A", aggregates: new Map([["amount", 120]]), children: [{ kind: "row", row }] }] }`.
- **Outline export (records under records):** `content: { kind: "outline", rows: [{ row: product, depth: 0 }, { row: variant, depth: 1 }] }`. Each row is a data row with its own id at its depth. XLSX writes the depth as the row's outline level (collapsible), PDF indents the first cell, and JSON keeps `depth`. CSV writes every row as a record line in the tree's order, with no level column and no indent, so the file still imports as records (the CSV writer's rule). `exporting()` exports a tree's page this way: the open sub-rows under their parents.
- **Pivot export:** `buildPivotDocument({ title, rowHeaders, columns: [{ id, path }], valueType, rows: [{ kind, id, labels, values }], totals })`, or `pivot` in the export context. Every level of a column path but the last becomes a header group.
- **Multi-sheet XLSX:** `buildWorkbook([{ name: "Pivot", document: pivot }, { name: "Data", document: rows }], options)`, then `createExcelJsWorkbookWriter().write(workbook)`.
- **Unicode PDF:** `createTablePdfRenderer({ font: { family: "NotoSans", fileName: "NotoSans.ttf", base64 } })`.
- **XLSX with header groups re-imported:** `workbookImportParser(reader, { headerRow: 2 })`.

## CSV

CSV goes through the same ports as the other formats. The engine itself, its options and its limits are in
[CSV.md](CSV.md).

- **Export:** `csvExportWriter()` is the `TableExportWriter` with `format: "csv"`, over `writeCsv`. Pass it to
  `executeExport` with the other writers; the command, the column permissions and the file sink are the same.
  - One header row of the column headers. Header groups are left out, with a `header-group-dropped` warning.
  - Data rows only. Group, subtotal and total rows are left out, with a `summary-rows-skipped` warning, so the file
    imports again as records.
  - Raw values stay typed. Dates are ISO 8601 instants in UTC (`2026-12-31T17:00:00.000Z`), which the import reads
    back exactly. A formula is written as its result: CSV has no formulas.
  - Text goes through the grid's one formula guard, `guardFormulaText`, as in XLSX.
  - Commas, CRLF and a byte order mark, so Excel reads the file as UTF-8 (`CSV_EXPORT_WRITE_OPTIONS`). Pass other
    `CsvWriteOptions` for another dialect.
- **Import:** `textImportParser()` is the `ImportRecordParser` with `kind: "text"`, over the streaming
  `createCsvParser`. `parseImportFile` sniffs delimited text as `text`, and the Web Worker's default parsers include
  it.
  - The file is read in 1 MiB chunks and decoded as UTF-8 as it streams. Bytes that are not UTF-8 are refused
    (`not-utf8`).
  - The first record names the columns. The delimiter and the line ending are detected, and blank lines are skipped.
  - Every field is text, or empty. The pipeline infers each column's type, as for any file.
  - The import's limits are the parser's: more rows than `maxRows` is `too-many-rows`, and more bytes than `maxBytes`
    is `too-large`, even when the file's size lied. The file is never truncated silently.
  - What the parser recovered from is a warning with a count: `headers-renamed`, `csv-missing-quote`,
    `csv-invalid-quote`, `csv-too-few-fields`, `csv-too-many-fields`, `csv-undetectable-delimiter`.

```ts
const result = await executeExport(command, { writers: [csvExportWriter(), jsonExportWriter()], sink, … });
const parsed = await parseImportFile(source, { parsers: [textImportParser(), jsonImportParser()] });
```

## Testing requirements

- **ui-kit-logic** (`src/data-grid/export`, `src/data-grid/import`, `src/pdf`):
  - 100% statements, branches, functions and lines.
  - The real jsPDF is run in Node and its output parsed: page count, the header on every page, wrapping, group rows and totals.
  - fast-check properties:
    - the formula guard;
    - Excel serial round trips (UTC over the full range, and Kuala Lumpur);
    - locale numbers;
    - export then import through JSON and through the workbook model, in three zones.
- **ui** (`src/internal/data-grid/adapters`):
  - 100% on all four measures.
  - The real ExcelJS is used, including a fast-check property that an arbitrary typed table survives a real XLSX file.
  - The worker is tested end to end through an in-memory worker that clones and transfers messages.
- **Import cases covered:** mapping, inference, validation errors, duplicates in the file and against existing keys, every limit (including a size that lies), a spoofed media type, cancel at each stage, atomic versus partial, retry.

## Known limitations

- **Unicode in PDF:** the built-in PDF fonts cover Windows-1252 only. Other characters are drawn as `?`, with a `pdf-characters-replaced` warning, unless the consumer passes a TrueType font. No font ships with the kit, because that would add a dependency.
- **Memory and zip bombs:** XLSX and JSON are parsed whole once read, within the byte limit. An XLSX zip bomb is bounded only by the compressed size, because ExcelJS inflates the whole workbook. The row limit applies after loading.
- **ExcelJS:**
  - It writes no quote-prefix flag. Guarded text keeps a visible leading apostrophe in the cell, and it stays on re-import.
  - The ExcelJS reader in a browser Web Worker has been tested in Node with an in-memory worker, not in a real browser.
- **Old workbooks:** `.xls` files are refused with a message asking for `.xlsx`.
- **Date limits:** a date outside 1900–9999 in the export's zone is written to XLSX as ISO text. The PDF date text is whatever the consumer's formatter gave.

## Red Flags & Anti-Patterns

- A `formulas: true` column whose values come from user input.
- `exportable: true` on a column the person cannot see in the grid.
- Calling `executeExport` without a `serverExport` and then fetching all rows to fill `loadedRows`.
- Parsing imported text with `Number()` or `new Date()` instead of `parseLocaleNumber` and `parseInstantText`.
- Keyed lookups on imported data through a plain object, instead of a `Map` or `Object.fromEntries`.
- Catching an export or import outcome and ignoring its `warnings`.
- Treating `committed` with `errors` as complete success. A partial import must show the error report.

## In the DataTable

```tsx
import { DataTable, exporting, importing, pagination, rowSelection } from "@repo/ui/components/data-table";

<DataTable
  source={todoPort}
  columns={columns}
  getRowId={(todo) => todo.id}
  aria-label="Todos"
  features={[
    pagination(),
    rowSelection(),
    exporting({ formats: ["csv", "xlsx"], serverExport: exportTodos, columns: { createdAt: { type: "date" } } }),
    importing({ schema: TodoSchema, fields, keyFields: ["title"], onImport: todoCommitter }),
  ]}
/>;
```

- **`exporting({ formats?, serverExport?, columns?, title?, labels?, loaders?, sink? })`**: an Export menu at the end
  of the toolbar. Choosing a format opens a dialog that reads the grid as it is then: the rows (this page, the loaded
  rows, the selection when `rowSelection()` is on, every matching row when `serverExport` is given), the columns
  (visible or every permitted one; the choice is hidden when they are the same), raw or shown values (raw by default
  for XLSX and JSON, shown for CSV and PDF), and the viewer's locale and zone. XLSX and PDF writers load only when
  used. A tree's open sub-rows go out under their parents, each with its own id, as an outline (see the outline
  example), and a selected sub-row is found among every row the grid holds. A pivot on screen is exported as its matrix by "this page". `serverExport` receives the grid's query and the
  ids of the permitted columns, and answers with a file.
- **`importing({ schema, fields, onImport, keyFields?, existingKeys?, limits?, formats?, mode?, number?, timeZone?,
  parsers?, sink?, labels?, errorReportLabels? })`**: an Import dialog at the end of the toolbar. Choose a file, map
  its columns to `fields` (suggested from the headers, with a sample), validate every row with `schema`, then commit
  through `onImport` (an `ImportCommitter`) all at once (`mode: "atomic"`, the default) or only the valid rows
  (`"partial"`). Progress is shown and Cancel stops it. Rows that fail are listed with their row number and reason,
  and a report can be downloaded. XLSX and JSON are parsed in a Web Worker, so ExcelJS stays out of the page's bundle.
  Options it had to correct are reported as grid warnings; after a commit, a server table reads its page again.
- Both work on local and server tables. Neither fetches rows itself: "every matching row" is the consumer's
  `serverExport`, and saved records come back through the read port.

Limitations of the UI: an export shows a spinner, not a percentage; CSV drops header groups and totals; a server export
is a file only; the import's error report names fields by their ids.
