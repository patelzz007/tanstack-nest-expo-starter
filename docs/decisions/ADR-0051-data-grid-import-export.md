# ADR-0051: The grid's import and export engine: one table document, a port per format

- **Status:** Accepted (2027-01-01, at integration); built in Phase 10
- **Decided by:** Owner (answer 6: jsPDF in `ui-kit-logic`, loaded on demand; answer 19: shared logic only on native;
  answer 38: "export all" goes through the consumer's server export; answer 49: imports in a Web Worker, 100 MB and
  500,000 rows; Phase 0 answers 2 and 7: the viewer's zone, and only duplicate ids throw). Agent: the table document,
  the ports, the security rules and the date handling below; the owner did not choose those separately.
- **Related:** [ADR-0034](ADR-0034-data-grid-ports.md), [ADR-0038](ADR-0038-data-grid-dates.md),
  [ADR-0039](ADR-0039-data-grid-errors.md), [ADR-0041](ADR-0041-data-grid-exceljs.md),
  [ADR-0042](ADR-0042-data-grid-jspdf.md), [ADR-0043](ADR-0043-data-grid-csv.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [audit](../initiatives/data-grid/DATA-GRID-AUDIT.md), defects D4, D5 and D7; the export track's draft

## Context

The audit found these problems with today's import and export:

- The grid's "PDF" is a print dialog.
- CSV and XLSX guard every cell against formula injection, numbers included, so `-5` becomes `'-5`.
- Hidden columns can leak.
- "Export all" fetches every row in the browser.
- There is no import at all.

ADR-0041, ADR-0042 and ADR-0043 chose the libraries. This record decides how the formats share one model, one set of
rules and one set of ports.

## Options

| Option                                                         | For                                                            | Against                                              |
| -------------------------------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------- |
| One writer function per format, each reading the grid's rows   | Little code at first                                           | Four copies of the column rules, the guard and dates |
| **One table document, then a writer per format behind a port** | One set of rules; formats are adapters; testable without a DOM | One more model to keep in step with the grid         |
| A library that does every format                               | One dependency                                                 | None fits all four formats with the security rules   |

## Decision

**The domain is `ui-kit-logic/src/data-grid/{export,import}`, framework-free, around a table document.** The document
holds:

- typed cells (dates as epoch ms, and formulas with their cached results);
- columns and header groups;
- group and subtotal rows, and the totals;
- the page setup.

Duplicate column or row ids throw, through Phase 1's `assertUniqueGridColumnIds` and `assertUniqueGridRowIds`. Every
other inconsistency is repaired and reported as a warning.

**CQRS:**

- `export` and `run-import` are typed commands, handled by `executeExport` and `runImport`. They return an outcome, and
  never grid state. The outcome is ok, error, rejected, failed with a retry, or cancelled.
- `previewImport` is the read side.
- A failed commit carries the validated records, so `retryImport` never reads the file again.

**The ports**, in `ui-kit-logic/src/data-grid/ports/`, beside Phase 1's `grid-ports.ts`: `FileSink`, `FileSource`,
`PdfRenderer`, `WorkbookWriter`, `WorkbookReader`, `TableExportWriter`, `ImportRecordParser`, `ServerExport` and
`ImportCommitter`. No library type crosses a port.

**The adapters:**

- **PDF:** jsPDF and jspdf-autotable in `ui-kit-logic/src/pdf/table-pdf.ts`, loaded by dynamic `import()`. It is its
  own entry, `@repo/ui-kit-logic/table-pdf`, not in the package root. jsPDF's module imports its never-installed
  renderers, and Metro cannot leave them out, so the phone never reaches it. The web builds list them as external. When the
  renderer fails, `buildTextPdf` writes the same rows, with a `pdf-text-fallback` warning.
- **XLSX:** ExcelJS in `packages/ui/src/internal/data-grid/adapters/xlsx/`, web only, loaded by dynamic `import()`.
- **Files:** the browser download and `File` reading in `adapters/files/`.
- **The Web Worker host** in `adapters/import/`. The worker is a thin adapter; the parsers stay pure.
- **CSV:** `csvExportWriter` and `textImportParser`, over the CSV engine of ADR-0043, behind the same writer and parser
  ports. The worker's default parsers include the text parser.

**Dates:**

- An XLSX date is a 1900-system serial of the wall clock in the export's zone, which is the viewer's (ADR-0038). Excel's
  1900 leap-year bug is applied both ways. On import, a serial is read through the import's zone.
- CSV writes an instant as ISO 8601 in UTC, which reads back exactly.
- ISO text with an offset is exact. Without one, it is a wall clock in the import's zone.

**Security, applied once in the domain:**

- **One formula-injection guard**, `guardFormulaText` in `data-grid/security/`, for CSV, TSV and XLSX text cells. A text
  cell that starts with `= + - @`, a tab, a CR, or their full-width forms gets a leading apostrophe. A plain decimal
  number is the exception, and typed numbers are never guarded.
- Characters XML cannot hold are removed. Text is capped at 32,767 characters, without splitting a surrogate pair.
- Formulas are written only for marked columns, only when the export keeps formulas, and only when they are safe.
  WEBSERVICE, HYPERLINK, DDE and the like become guarded text.
- Only permitted columns are exported (`exportable ?? visible ?? true`). The server export receives the permitted
  column ids, and its rows are read again through the grid's column definitions.
- File names are made safe.
- On import:
  - The content is sniffed from the bytes; the name and the media type are only compared with it.
  - The limits are configurable, and are checked again on a worker's answer. They are never met by silent truncation.
  - `__proto__` keys are dropped.
  - Tree walks are iterative, bounded at depth 32.
  - Formulas are never evaluated.

## As built (wiring track, 2027-01-01)

**`exporting()`**

- The person picks the format in the menu.
- Progress shows as a spinner, not a percentage.
- CSV drops header groups and totals.
- A server export writes a file only.
- The pivot matrix is optional.

**`importing()`**

- Extra options: `number`, `timeZone`, `parsers`, `sink` and `errorReportLabels`.
- `existingKeys` is a function.
- The report names fields by their ids.
- The dialog names fields by their labels, and reports a cancel honestly (`d25c4985`).
- Duplicate field ids throw (answer 7).

**Bulk actions.** A destructive bulk action now asks for confirmation on picked rows too (`423710e3`). The option is
`confirm: "always" | "all-matching"`; a destructive action defaults to `"always"`. An action that can be undone may
pass `"all-matching"`, as E8's Reject does.

## Consequences

- **Good:** every format shares one model and one set of rules. Each format is an adapter, tested with the real
  library (jsPDF and ExcelJS run in the tests).
- **Good:** "export all" never fetches every row in the browser, and a hidden column never leaks.
- **Bad:** PDF text outside Windows-1252 needs a font from the consumer; none is shipped.
- **Bad:** an XLSX zip bomb is bounded only by the compressed size, because ExcelJS inflates the whole workbook.
- **Bad:** guarded text keeps a visible apostrophe when it is imported again.
- **Bad:** ExcelJS inside a browser worker has not been tested in a real browser yet.
- **Bad:** transfer warnings are `TransferWarning` values with a free-text code, not Phase 1's `GridWarning`. A caller
  passes them on to its `GridWarnings` port.

## Look at this again when

- `exporting()` and `importing()` wire this into `DataTable` (Phase 10.3).
- A preset needs Unicode PDFs by default, or XLSX files large enough that the zip-bomb bound matters.
- Phase 13 deletes `packages/ui/src/lib/table/export.ts`, which this engine replaces.
