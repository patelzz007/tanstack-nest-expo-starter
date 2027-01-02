# ADR-0043: Our own CSV parser in place of Papa Parse

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phase 10
- **Decided by:** Owner (answer 39: build what Papa Parse does in our own code, so we control it; keep Papa Parse's
  licence notice if any of its code is ported; answer 49: imports in a Web Worker, 100 MB and 500,000 rows). Agent: the
  behaviour list, the API names and where the code goes; the owner did not choose those separately.
- **Related:** [ADR-0034](ADR-0034-data-grid-ports.md), [ADR-0041](ADR-0041-data-grid-exceljs.md),
  [ADR-0044](ADR-0044-data-grid-fast-check.md), [ADR-0046](ADR-0046-data-grid-spreadsheet-model.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [dependency decisions](../initiatives/data-grid/DEPENDENCY-DECISIONS.md) §7; the
  [audit](../initiatives/data-grid/DATA-GRID-AUDIT.md), finding 8 and defects D4 and D7

## Context

There is no CSV import. The only parser is a hand-written `parseCsv` in a showcase recipe
(`apps/admin/src/features/showcase/examples/data-table/data-table-recipe-csv-import.tsx:17`). The TSV clipboard
parser (`packages/ui-kit-logic/src/spreadsheet/table-engine-clipboard.ts:26-86`) has its own quoted-field scanner. The
CSV writer (`packages/ui-kit-logic/src/table/export-text.ts:15-64`) has a formula guard that turns negative numbers such
as `-5` into the text `'-5` (`:31-35`), and the header row holds column ids, not titles
(`packages/ui/src/lib/table/export.ts:34-44`).

## Options

| Option                        | For                                                             | Against                                                                              |
| ----------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Papa Parse 5.7.2 (MIT)        | Mature; streaming; a worker mode                                | Not ours to change; its source uses what our strict rules ban; the owner declined it |
| **Our own parser and writer** | We control it; strict-typed; one scanner for CSV, TSV and paste | We write and test every behaviour ourselves                                          |

## Decision

**A streaming CSV and TSV state machine in `packages/ui-kit-logic/src/data-grid/csv/`**, framework-free, on all three
runtimes. It matches the Papa Parse behaviours listed in the
[dependency decisions](../initiatives/data-grid/DEPENDENCY-DECISIONS.md) §7, in our own API: delimiter and newline
detection, RFC 4180 quoting, headers with duplicates renamed, typing off by default, preview, comments, empty lines,
chunks (a quoted field may span two), abort, truncation at the row and byte limits, a stripped BOM, and issues with row
numbers that never throw. Rows are built so a header can never pollute a prototype. URL download is not ported: the
grid never fetches by itself (answer 38).

- **The writer** (`writeCsv`) moves beside the parser. Its formula guard applies to text cells only, never to typed
  numbers, and the header row holds the column titles.
- **The TSV clipboard parser becomes one configuration** of the same tokenizer (a tab, no header, no typing), so there
  is one quoted-field scanner.
- **The web adapter** (`packages/ui/src/internal/data-grid/adapters/import/`) runs it in a Web Worker on
  `File.stream()`, with progress and cancel.
- **It is written from the behaviour list, not ported.** If any Papa Parse code is ported after all, its MIT notice
  goes in the file's header and in `packages/ui-kit-logic/THIRD-PARTY-NOTICES.md`, and the PR says so.

**No package is added**, so nothing for this record is on the branch `task/data-grid-deps`.

### The spec's §7 criteria, for building it ourselves

| Criterion                  | Answer                                                                              |
| -------------------------- | ----------------------------------------------------------------------------------- |
| Missing capability         | CSV and TSV import that streams, with detection, typing, preview and per-row issues |
| Existing dependencies      | None parses CSV; the clipboard scanner is the start of one                          |
| Maintenance                | Ours                                                                                |
| React 19                   | Not relevant                                                                        |
| Node and runtimes          | Platform-free; browser, Node and React Native                                       |
| Browser-only parts         | Only the Web Worker adapter, in `packages/ui`                                       |
| TypeScript strictness      | Written under the repository's strict rules                                         |
| Bundle size                | Small, measured in Phase 10; the worker is a lazy chunk                             |
| Licence                    | Ours; Papa Parse's MIT notice only if any of its code is ported                     |
| If it becomes unmaintained | It is ours; Papa Parse could stand behind the same functions                        |

## As built (CSV track, 2027-01-01)

- The engine is in `packages/ui-kit-logic/src/data-grid/csv/` and is exported from the data grid's entry. One
  quoted-field scanner serves CSV and clipboard TSV (`parseTsvClipboard`, `writeTsvClipboard`).
- **The parser is a pure state machine over string chunks.** Byte decoding and `File` I/O belong to the web host. The
  options are Zod-branded value objects. Issues are values, and malformed input never throws.
- **Headers are safe.** Rows carry `byName` as a `Map`. A header called `__proto__`, `constructor` or `prototype` is
  renamed and reported.
- **Limits:** 100 MB and 500,000 rows by default (answer 49). A clipboard paste also has a limit of 1,000,000 cells.
- **The formula guard** puts an apostrophe before a text cell that starts with `= + - @ \t \r`. It skips a cell whose
  text is a plain decimal number, and typed numbers are never guarded. The clipboard writer has the guard off, so a
  copied formula pastes as a formula.
- **Where it deliberately differs from Papa Parse:**
  - A final line ending adds no empty row (RFC 4180).
  - Field counts are checked without a header too, against the first row.
  - A malformed quote keeps the field exactly as written.
  - A separate escape character escapes the quote and itself.
  - Typing keeps leading-zero integers, and integers past 2^53, as text.
  - The delimiter is a single character.
  - `newline: "any"` handles mixed files and the clipboard.
  - There is no `download`, `worker`, `encoding`, `fastMode` or `beforeFirstChunk`.
- No Papa Parse code was ported, so no licence notice is needed.

Still to do: the Web Worker host and the import feature (Phase 10.3); moving `table-engine-clipboard.ts` and
`export-text.ts` onto this engine (Phase 13).

## Consequences

- **Good:** one scanner for files and paste, under our rules and tests.
- **Good:** the negative-number bug and the id header go.
- **Bad:** every CSV edge case is ours to find; the behaviour list and fast-check properties (a write then a parse
  gives the rows back; a chunk boundary never changes the result) guard it.

## Look at this again when

- A real file parses differently from Excel or Papa Parse: add the case to the list and its test.
- Imports need an encoding other than UTF-8.
