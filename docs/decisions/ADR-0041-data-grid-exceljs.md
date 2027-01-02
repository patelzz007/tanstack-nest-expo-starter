# ADR-0041: ExcelJS for XLSX, imported dynamically

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phase 10
- **Decided by:** Owner (answer 40: ExcelJS, imported dynamically; answer 49: imports up to 100 MB and 500,000 rows,
  parsed in a Web Worker). Agent: where it goes, the port, and the security checks; the owner did not choose those
  separately.
- **Related:** [ADR-0034](ADR-0034-data-grid-ports.md), [ADR-0036](ADR-0036-data-grid-platforms.md),
  [ADR-0043](ADR-0043-data-grid-csv.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [dependency decisions](../initiatives/data-grid/DEPENDENCY-DECISIONS.md) §1; the
  [audit](../initiatives/data-grid/DATA-GRID-AUDIT.md), defect D5

## Context

Today's "xlsx" export writes SpreadsheetML 2003 XML as `.xls`, with every cell a string
(`packages/ui-kit-logic/src/table/export-text.ts:95-108`, `packages/ui/src/lib/table/export.ts:57-64`; native
`packages/ui-native/src/lib/data-table.ts:195`). That format cannot be imported, and Excel warns when it opens it. There
is no XLSX import at all.

## Options

| Option                            | For                                                 | Against                                                     |
| --------------------------------- | --------------------------------------------------- | ----------------------------------------------------------- |
| Keep SpreadsheetML                | No dependency                                       | Not XLSX; no import; Excel warns                            |
| Write OOXML by hand               | No library                                          | Needs a ZIP reader and writer, which is a dependency anyway |
| **ExcelJS, imported dynamically** | Reads and writes real XLSX; MIT; the owner's choice | No stable release since 2023; old dependencies              |

## Decision

**`exceljs` ^4.4.0 is a dependency of `@repo/ui`**, used only in `packages/ui/src/internal/data-grid/adapters/xlsx/`
(web only), through a dynamic `import()` when a person exports or imports a workbook. It never runs in a server render
or on the phone.

- It sits behind a workbook port, defined by the export and import work. The cell model, the type mapping and the
  formula guard live in `ui-kit-logic` and do not know ExcelJS.
- **An import runs in a Web Worker**, with the 100 MB and 500,000-row limits checked before and while parsing. Both are
  configurable.
- **The file's type is checked from its ZIP signature** (`PK\x03\x04`), never from its name or MIME type.
- **Formula injection:** on export, a text cell that starts with `= + - @`, a tab or a carriage return is written as
  text. A real formula is written as a formula only when the column says so. On import, a formula cell becomes
  `{ kind: "formula", text }` and is evaluated only by our own engine, when the formula feature is on
  ([ADR-0047](ADR-0047-data-grid-formula-engine.md)).
- Every value from ExcelJS is narrowed with a Zod schema before it reaches the grid.

**Already added:** on the branch `task/data-grid-deps`, commit `087a8dea`. `pnpm audit` is run when the adapter is
built in Phase 10, and its result is written in `PROGRESS.md`.

### The spec's §7 criteria

| Criterion                  | Answer                                                                                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Missing capability         | Real `.xlsx` (OOXML) read and write                                                                                                                  |
| Existing dependencies      | None reads or writes a ZIP container                                                                                                                 |
| Maintenance                | **The weak point.** 4.4.0, published 2023-10-19, and no stable release since; old dependencies (`archiver` ^5, `unzipper` ^0.10, `uuid` ^8 and more) |
| React 19                   | Not relevant: no React dependency                                                                                                                    |
| Node and runtimes          | `engines.node` >=8.3.0; the browser field points to a prebuilt UMD bundle; no ESM entry, so Vite pre-bundles it                                      |
| Browser-only parts         | Loaded only in web code, only on an export or import; imports in a Web Worker; not for React Native                                                  |
| TypeScript strictness      | Ships `index.d.ts`; some cell values are loosely typed, so the adapter narrows each with Zod                                                         |
| Bundle size                | About 250–300 KB gzip (estimate), all in a lazy chunk; nothing on first load; its budget warns when passed                                           |
| Licence                    | MIT; its dependencies are MIT, ISC and similar, checked with `pnpm licenses list`                                                                    |
| If it becomes unmaintained | It is one adapter behind one port; a replacement is one new adapter, chosen by the owner                                                             |

## Consequences

- **Good:** real XLSX in and out, with typed cells.
- **Good:** no page pays for it until a person exports or imports.
- **Bad:** an unmaintained library with old dependencies; a security advisory may force a replacement.
- **Bad:** the worker shell is a few lines that jsdom cannot run; its logic is platform-free and tested directly.

## Look at this again when

- `pnpm audit` reports an advisory in ExcelJS or its dependencies.
- ExcelJS publishes a new stable release, or a maintained MIT replacement appears.
