# Data grid security

## Purpose

This guide records how the data grid meets spec §10's security rules, and where each control is in the code and its
tests. It is the plan 13.4 security review of #51, written against the code at integration on 2027-01-01. It covers
`DataTable`, `Spreadsheet`, the cell renderers, the domain in `@repo/ui-kit-logic`, the grid contracts in
`@repo/contracts`, and the API's grid endpoints.

The review found three gaps and fixed them, each test first:

- the Spreadsheet's copy put text that a spreadsheet would run on the clipboard as it was (`0b421820`);
- the address's grid parameters were parsed whole before the query's limits applied (`18ed5348`);
- no test showed that a paste's HTML is ignored (`19c8370b`).

## Scope

In scope:

- files the grid writes and reads;
- the clipboard;
- what cells render;
- the address bar;
- stored preferences and views;
- the query a grid sends, and how the API plans it;
- bulk commands;
- the generated-records endpoint of the million-row test.

Out of scope:

- who may see which rows or columns. That is the API's decision. The grid takes data the app has already authorised
  (spec §10, "Multi-tenancy awareness") and never builds a tenant filter or permission.
- sign-in (#41).

## Architecture

Each control lives in one place, in the layer that owns the rule:

| Concern                            | Where                                                                                                                                                                               |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formula injection in files         | `ui-kit-logic/src/data-grid/security/formula-guard.ts` (`guardFormulaText`), used by `csv/csv-writer.ts` (CSV, TSV) and `export/workbook-model.ts` (XLSX)                           |
| Formulas that reach outside a file | `ui-kit-logic/src/data-grid/export/text-safety.ts` (`isUnsafeFormula`: `WEBSERVICE`, `HYPERLINK`, `IMPORT*`, DDE `\|`, …)                                                           |
| Formula injection on copy          | `SpreadsheetWorkbook.clipboardText` (`workbook/workbook.ts`), written by `use-spreadsheet-controller.ts`                                                                            |
| The API's CSV                      | `apps/api/src/platform/export/csv.ts` (`csvCell`): the same rule, kept in the API because it runs compiled `nodenext` code                                                          |
| Import                             | `ui-kit-logic/src/data-grid/import/`: `import-pipeline.ts` (limits, sniffing), `file-sniff.ts`, `parsed-table.ts` (`ImportLimitsSchema`), `json-import.ts`, `workbook-import.ts`    |
| The import worker                  | `packages/ui/src/internal/data-grid/adapters/import/worker-import-parser.ts` (one worker per parse, answers checked by `import-worker-protocol.ts`)                                 |
| Paste                              | `components/spreadsheet/spreadsheet-grid.tsx` (`text/plain` only), `adapters/clipboard/web-grid-clipboard.ts` (`readText`/`writeText` only)                                         |
| Links and images in cells          | `components/data-table-cells/shared/safe-url.ts` (`safeLinkHref`, `safeImageSource`), used by the link, avatar and strip cells                                                      |
| The address bar                    | `ui-kit-logic/src/data-grid/query/grid-query-url.ts` (`decodeGridQueryParams`), then `grid-query-normalize.ts`                                                                      |
| Stored preferences, views, filters | `ui-kit-logic/src/data-grid/preferences/preferences-codec.ts` (`parseStoredJson`), `preferences-json.ts`, `preferences-document.ts`                                                 |
| The query's limits                 | `packages/contracts/src/grid.ts` (`GRID_FILTER_MAX_DEPTH` 4, `GRID_FILTER_MAX_CHILDREN` 20, `GRID_FILTER_MAX_CONDITIONS` 100, `GRID_MAX_SORTS` 16, `GRID_MAX_SEARCH_LENGTH` 500, …) |
| Server query planning              | `apps/api/src/platform/grid/`: `grid-catalog.ts` (the allow-list), `prisma-where.ts`, `grid-order.ts`, `grid-predicate.ts`, `grid-export.ts`                                        |
| Bulk commands                      | `apps/api/src/contexts/todos/application/todo-selection.ts` (`selectTodos`)                                                                                                         |
| Columns a person may not see       | `internal/data-grid/use-grid.ts` (drops `meta.access: "hidden"` columns before the table exists); `features/exporting/export-columns.ts`                                            |
| The generated-records endpoint     | `apps/api/src/platform/config/env.ts` (`GRID_FIXTURES_ENABLED`), `app.module.ts` (`ConditionalModule`)                                                                              |

## Responsibilities

### Files the grid writes

- **One guard.**
  - Every text cell of a CSV, TSV or XLSX file goes through `guardFormulaText`. A text that starts with `=`, `+`,
    `-`, `@`, a tab, a carriage return, or the full-width `＝ ＋ － ＠` gets a leading `'`.
  - A plain decimal number (`-5`, `+3`, `-1.5e3`) is left alone, and typed numbers, booleans and empty cells are never
    touched (the audit's bug D4).
  - A CSV file's header row is guarded too.
- **XLSX formulas.**
  - A formula that calls a function reaching outside the workbook is written as text, never as a formula (see
    `isUnsafeFormula`).
  - Text is stripped of characters XML cannot hold, and is capped.
- **The API's CSV.** `csvCell` applies the same rule, full-width forms included, because the API cannot import
  `@repo/ui-kit-logic`'s TypeScript source. The two are kept alike by their tests (`csv.spec.ts` beside
  `formula-guard.test.ts`).
- **Only permitted columns.**
  - A column whose `meta.access` is `"hidden"` is removed before the table exists, so no export, filter or menu ever
    sees it (spec do 23).
  - "All columns" means every column the person may see, not every field of the record.
  - A server export is the consumer's `serverExport` callback. Without one, "every matching row" is not offered. The
    API's export writes only fields of the grid's catalogue.

### The clipboard

- **Copy.**
  - The Spreadsheet's copy writes `SpreadsheetWorkbook.clipboardText` for each cell. A formula the engine holds keeps
    its text, so it pastes as a formula, as Excel's own copy does, unless it calls a function that reaches outside
    the workbook.
  - Every other cell goes through `guardFormulaText`.
  - A paste of the same copy back into the sheet reads the unguarded cells, so the guard never changes a value that
    stays in the sheet.
- **Paste.** Paste reads `text/plain` only, and the toolbar reads `navigator.clipboard.readText()`. HTML on the
  clipboard is never read, so it is never rendered (answer 35).
- **Limits.** A paste larger than the clipboard feature's limit is refused, and a large or partly invalid paste is
  shown before it is applied (CLIPBOARD.md).

### Import

- **Limits.**
  - 100 MiB and 500,000 rows by default, and 1,000 columns (`ImportLimitsSchema`, answer 49).
  - A file that claims to be larger is refused before a byte is read.
  - A source that grows past the byte limit while it is read is stopped.
  - The limits are checked again on the worker's answer, because the worker is another program.
  - Limits a consumer gives that are not usable fall back to the defaults, with a warning.
- **Sniffing by content.**
  - `sniffContent` reads the first bytes and decides what the file is: XLSX, JSON, UTF-8 text, or an old `.xls`, a
    PDF, UTF-16 text or other binary, which it refuses.
  - The name and the media type only add a warning when they disagree. An extension is never trusted.
- **Worker isolation.**
  - XLSX and JSON parse in a module Web Worker, one per parse.
  - The file is streamed in transferred chunks.
  - Every answer is checked against the protocol's zod schemas. An answer that breaks the protocol is a
    `worker-failed` error, never data.
- **Cancel.** A cancel settles the parse at once and terminates the worker, so the work really stops. The worker is
  terminated when the parse ends either way.
- **No code runs.**
  - No `eval`, `new Function` or `innerHTML` anywhere in the grid.
  - An imported formula is text until the grid's own formula engine reads it. The engine parses into a syntax tree,
    with bounded length, depth, range size and evaluation steps (`formulas/limits.ts`).
- **Prototype keys.**
  - `json-import.ts` drops `__proto__` keys while parsing, and counts them in a warning.
  - The CSV parser renames the headers `__proto__`, `constructor` and `prototype` and reports it.
  - Rows are `Map`s.

### What cells render

- **No HTML.** No cell, renderer or grid component uses `dangerouslySetInnerHTML`; values render as React text. The
  one `<style>` the kit injects (`components/chart.tsx`) gets fixed series keys from the group chart (`value`,
  `var(--chart-1)`), never row data.
- **Links.**
  - `safeLinkHref` lets a cell link only to `http:`, `https:`, `mailto:` or a same-site path, parsed by the URL parser.
    So leading spaces, tabs inside the scheme and upper case are caught.
  - `javascript:`, `data:`, `vbscript:` and protocol-relative addresses (`//evil.example`, `/\evil.example`) render as
    plain text.
  - Addresses are at most 2,048 characters.
  - Every link to another site carries `rel="noopener noreferrer"`.
  - An image may load only from `http:`, `https:` or a same-site path.

### The address bar

- **Versioned.** The parameters carry `v=1`. An unknown version is ignored as a whole, with one warning.
- **Bounded before reading.** A parameter longer than `GRID_URL_MAX_PARAM_LENGTH` (32,768 characters) is ignored
  with a `query-limit-exceeded` warning, before `JSON.parse` or a split.
- **Bounded while reading.**
  - The filter's tuples are read no deeper than `GRID_FILTER_MAX_DEPTH`.
  - `normalizeGridQuery` then keeps what the contract allows. Each limit dropped is a warning: the catalogue's
    fields, their operators, at most 16 sorts, 8 grouping fields, 100 conditions, 500 search characters and
    1,000 rows a page.
- **Never throws.** A filter that is not JSON, an unknown column or a wrong operand warns and falls back to the
  grid's own state, so a mistyped or hostile link still opens the page.

### Stored preferences, views and filters

- **Before parsing.** Stored text longer than 512 KiB is refused.
- **While parsing.**
  - The parsed value must pass a schema built level by level: no more than 22 levels for a document, 8 for an opaque
    JSON part, 1,000 entries per list or object, and 10,000 characters per string.
  - Then comes the versioned document schema, with its own bounds: 500 columns, 50 sorts, 200 filters and 200-character
    ids.
  - Older versions are migrated step by step, each step checked against its own frozen schema.
- **Prototype keys.** Zod's records drop a `__proto__` key, and a test shows a stored `__proto__` never changes an
  object's prototype.
- **Bad input.** It is discarded with a warning naming why (`too-large`, `corrupted-json`, `unrecognised`), and the
  grid's defaults apply.

### The server

- **A typed plan, never SQL.**
  - The API reads a `GridQuery` that the contract has validated with the same limits as the client
    (`GridQuerySchema`).
  - It checks every field against the grid's catalogue, an allow-list of fields with their kinds and operators.
  - It builds Prisma's `where` and `orderBy` as data. There is no raw SQL anywhere in the API.
  - A field name from a request is never used to look anything up.
  - `__proto__`, `constructor` and `prototype` are refused as field names by the contract.
- **Bulk on every matching row.**
  - The client always confirms an all-matching action: `confirm` is `"always"` or `"all-matching"`, never off. The
    question names the count when the source knows it.
  - The command sends the query (`match`), the ticked-off ids (`excluded`) and the count the person confirmed
    (`expectedCount`), never a list of every id.
  - The API plans the rows again from the query when the command runs. If the count differs from the confirmed one,
    it answers `conflict` with both counts and changes nothing.
  - Picked ids (the `explicit` scope) are bounded at 1,000, and a missing one is a conflict too.
- **The generated-records endpoint.**
  - The million-row test's endpoint exists only when `GRID_FIXTURES_ENABLED=true`.
  - The environment schema refuses that setting in production, and `NODE_ENV` defaults to production. So the API
    stops at start-up rather than serve it.
  - The module is registered through `ConditionalModule`, so without the setting the route does not exist and is not
    documented.

## How to use it

- Pass the grid data the person may see, and say which columns they may not with `meta.access: "hidden"`, or with
  the column helpers' `canSee`. The API must still refuse what they may not read.
- For a server table, pass a `source` port over `@repo/query`, and a `serverExport` for exports of every matching row.
- Keep the import's limits at their defaults unless a lower one suits the page.
- Send bulk changes through `bulkActions({ port })`. Let the API re-plan and answer `conflict`.

## How not to use it

- Don't treat a hidden column, a hidden row or a disabled control as protection. The API decides.
- Don't turn the formula guard off (`formulaGuard: "off"`) for a file a person downloads.
- Don't render a cell's value as HTML in a custom renderer, and don't build a link's `href` without `safeLinkHref`.
- Don't pass ids from the client as the target of an all-matching change, and don't let a server apply one without
  checking `expectedCount`.
- Don't raise `GRID_FIXTURES_ENABLED` outside development or test. The API will not start.

## Dependencies

- zod: every untrusted shape.
- ExcelJS: reads and writes XLSX, in the worker for import and lazily for export.
- jsPDF and jspdf-autotable: PDF, text only.
- The browser's `URL`, `Worker` and Clipboard API, behind ports.

## Examples

```ts
import { guardFormulaText, isUnsafeFormula } from "@repo/ui-kit-logic";

guardFormulaText('=HYPERLINK("https://evil.example")'); // → '\'=HYPERLINK("https://evil.example")'
guardFormulaText("-5"); // → "-5": a plain number is left alone
isUnsafeFormula("=WEBSERVICE(A1)"); // → true: written as text in an XLSX file, guarded on copy
```

```ts
import { safeLinkHref } from "@repo/ui/components/data-table-cells/data-table-cells";

safeLinkHref("javascript:alert(1)"); // → null: the cell shows plain text
safeLinkHref("https://example.com/a"); // → { kind: "external", href: "https://example.com/a" }
```

## Testing requirements

Each control has tests beside it (rule 11), and a change to one keeps them passing at 100% coverage:

| Control                  | Tests                                                                                                                                                                                                             |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The formula guard        | `security/__tests__/formula-guard.test.ts`, `csv/__tests__/csv-properties.test.ts`, `export/__tests__/text-safety.test.ts`, `export/__tests__/workbook-model.test.ts`, `apps/api/src/platform/export/csv.spec.ts` |
| Copy                     | `workbook/__tests__/workbook.test.ts` ("the workbook's clipboard text"), `components/spreadsheet/__tests__/spreadsheet-clipboard.test.tsx`                                                                        |
| Paste                    | `spreadsheet-clipboard.test.tsx` ("reads only the plain text of a paste"), `adapters/clipboard/__tests__/web-grid-clipboard.test.ts`                                                                              |
| Import                   | `import/__tests__/import-limits.test.ts`, `file-sniff.test.ts`, `import-pipeline.test.ts`, `json-import.test.ts`, `adapters/import/__tests__/import-worker.test.ts`                                               |
| Links and images         | `data-table-cells/shared/__tests__/safe-url.test.ts`, `data-table-cells/__tests__/link-cell.test.tsx`                                                                                                             |
| The address bar          | `query/__tests__/grid-query-url.test.ts`, `grid-query-normalize.test.ts`                                                                                                                                          |
| Stored preferences       | `preferences/__tests__/preferences-codec.test.ts`, `preferences-document.test.ts` (`__proto__`), `preferences-migrations.test.ts`                                                                                 |
| Contract limits          | `packages/contracts/src/__tests__/grid.test.ts`                                                                                                                                                                   |
| Server planning          | `apps/api/src/platform/grid/grid-catalog.spec.ts`, `prisma-where.spec.ts`, `grid-export.spec.ts`                                                                                                                  |
| Bulk conflicts           | `apps/api/src/contexts/todos/application/todo-grid-commands.spec.ts`                                                                                                                                              |
| The generated records    | `apps/api/src/platform/config/env.spec.ts` (refused in production), `apps/api/test/grid-fixtures.e2e-spec.ts` (absent unless on)                                                                                  |
| Hidden columns in export | `features/exporting/__tests__/exporting.test.tsx`                                                                                                                                                                 |

## Known limitations

- **XLSX size.**
  - ExcelJS loads a whole workbook before the row limit is checked, so a small file that unzips to a very large sheet
    can exhaust the worker's memory.
  - The page survives: the worker's error is a `worker-failed` import error.
  - There is no cap on the unzipped size yet.
- **A cell's Copy button** (the text cell's copy affordance) copies the value as it is, unguarded, because it is meant
  for pasting into any field, not a spreadsheet.
- **The API's CSV guard** is a second copy of the rule. A change to one must be made to the other; their tests list
  the same cases.
- **Sign-in is not built (#41).** The API's grid endpoints have no sign-in check yet, and permissions per column are
  the app's to add.

## Red flags and anti-patterns

| Red flag                                                       | Do instead                                                  |
| -------------------------------------------------------------- | ----------------------------------------------------------- |
| Prefixing every cell that starts with `-` in an export         | `guardFormulaText`, which leaves plain numbers alone        |
| `dangerouslySetInnerHTML` in a cell                            | React text, or a renderer of `data-table-cells`             |
| `<a href={row.url}>`                                           | `safeLinkHref(row.url)`, or the link cell                   |
| Reading `text/html` from a paste                               | `text/plain` only                                           |
| `JSON.parse` of an address or stored text without a size check | `decodeGridQueryParams`, `parseStoredJson`                  |
| A server building SQL from a filter                            | The catalogue and a typed plan (`prisma-where.ts`)          |
| A bulk command carrying every matching id                      | `all-matching` with `match`, `excluded` and `expectedCount` |
| Trusting a file's extension                                    | `sniffContent`                                              |
