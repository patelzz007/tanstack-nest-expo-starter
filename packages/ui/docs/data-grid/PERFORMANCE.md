# Data grid performance, memory and bundle size

What the data grid costs, measured on one machine, set against the targets of spec §5.11 and §13.5. Phase 0
answer 46 decided how benchmarks run: Vitest bench, run locally on the owner's Mac, results recorded here, no CI gate.
Answer 47 decided how bundle size is handled: lazy chunks, a budget per component, and a warning (not a failure) when
a budget is exceeded.

Every number below was measured. Where a target is missed, or cannot be measured yet, the table says so.

## How to run it

| Command              | What it does                                                                                                                                                                                                                                        |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm bench`         | Builds the packages, then runs every `*.bench.ts(x)` in `@repo/ui-kit-logic` and `@repo/ui`, one package and one file at a time (`--concurrency=1`, `--no-file-parallelism`), and prints a table per benchmark.                                     |
| `pnpm bench:million` | Builds the API, starts it with `GRID_FIXTURES_ENABLED=true` on port 4610 (`--port` to change it), pages through its million generated records through the real HTTP endpoint, prints the machine and a latency table, and stops the API by its pid. |
| `pnpm budgets`       | Builds both apps and the bundle probe, then prints each component's gzip size against its budget and checks that ExcelJS, jsPDF and the import worker are never in a main bundle. It only warns: it always exits 0.                                 |

`pnpm test` and the coverage run never collect a benchmark: Vitest's `benchmark.include` picks up `*.bench.ts(x)`,
and `test.include` does not. Rule 11 places a benchmark in the `__tests__/` folder beside the code it measures, and
`pnpm architecture` refuses one anywhere else (`packages/quality-gates/src/test-placement.ts`).

| What                    | Where                                                                                                                 |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Logic benchmarks        | `packages/ui-kit-logic/src/data-grid/*/__tests__/*.bench.ts`                                                          |
| Their seeded fixtures   | `packages/ui-kit-logic/test/data-grid/bench-fixtures.ts`                                                              |
| Component benchmarks    | `packages/ui/src/components/data-table/__tests__/data-table.bench.tsx`, `.../adapters/xlsx/__tests__/*.bench.ts`      |
| Million-record scenario | `packages/quality-gates/src/grid-million.ts` (logic), `grid-million-node.ts` (process, HTTP), `grid-million-bin.ts`   |
| Bundle budgets          | `packages/quality-gates/src/bundle-budgets.ts` (the budgets), `bundles.ts` (the measurement)                          |
| Bundle probe            | `packages/ui/test/bundle-probe/`, built by `packages/ui/bundle-probe.config.ts` into `packages/ui/dist/bundle-probe/` |

## The reference machine

Measured on 2027-01-01.

| What        | Value                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------- |
| Machine     | Apple M1 Max (`sysctl -n machdep.cpu.brand_string`), 10 cores (8 performance, 2 efficiency) |
| Memory      | 64 GiB                                                                                      |
| OS          | macOS 27.4, on AC power                                                                     |
| Node        | v26.15.1                                                                                    |
| Test runner | Vitest 5.1.2 through vite-plus 1.12.0 (tinybench underneath)                                |
| DOM         | jsdom (the component benchmarks); no browser                                                |

## How the numbers were taken, and how far to trust them

- One serial run: one package at a time, one file at a time. Each benchmark runs for at least 750 ms and 10
  iterations after 2 warm-up iterations (1,500 ms, 5 iterations and 1 warm-up at 100,000 rows).
- **The machine was not idle.** Other test runs shared it during these measurements (a load average of about 19–33
  on 10 cores was seen just after them). Every figure here is therefore an upper bound, and the tables should be
  re-measured on an idle machine, with `pnpm bench` and `pnpm bench:million`, before any number is used as a baseline
  or a target is called met by a small margin.
- All times are milliseconds per operation. tinybench reports p50, p75 and p99 but not p95, so the tables give **p99
  in place of the p95 the targets name**: a stricter figure. Mean and max show the garbage-collection spikes that p50
  hides.
- Vitest runs the code through Vite's module runner, which turns every cross-module call into a getter call. Vitest
  warns about it ("accessed module export getters too many times") on most benchmarks here. The numbers are therefore
  an **upper bound** of what the same code costs in a bundled app.
- Data is generated from a fixed seed (`seededRandom`, mulberry32), so every run measures the same rows.
- Run-to-run noise is real. An earlier run with benchmark files in parallel gave 40–150% higher numbers (the XLSX
  export took 842 ms instead of 346 ms); only the serial run is recorded. The million scenario was run three times and
  its range is given.
- jsdom is not a browser. It has no layout, paint or scrolling, so it says nothing about frame rate or about the
  100 ms first-render target in a real page. The DataTable rows below measure React plus jsdom's DOM work.

## Against the targets of §5.11

| Target (§5.11)                                             | Result                                                                                                                                                                                                                                                                                                                                                                                    | Status                                 |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Initial interactive grid under 100 ms for local data       | In jsdom, mounting the new `DataTable` with 1,000 rows × 10 columns, every row in the DOM, takes 177 ms (p50); 100 × 100 takes 163 ms. Not measured in a browser.                                                                                                                                                                                                                         | **Not verified; jsdom misses**         |
| Common state update under 16 ms at p95                     | At 1,000 rows every logic operation is within it (worst p99: search 11.0 ms). At 10,000 rows filter (p99 9.5), facets (7.3), aggregation (6.1) and 500-column filter/sort are within it; search (p99 50.5), sort (38.3), a full page query (57.2), grouping (23.8) and pivot (24.3) miss. At 100,000 rows only selection is within it. A jsdom re-render of 1,000 rows takes 91 ms (p50). | **Met at 1k; missed at 10k and 100k**  |
| Scroll at about 60 FPS                                     | Not measured: `virtualization()` exists, but jsdom does not scroll. Frame rates are measured in a browser, separately.                                                                                                                                                                                                                                                                    | **Not measurable yet**                 |
| Selection update without a full-dataset rerender           | The selection model never enumerates the rows: select-all and Shift+click extend take well under a microsecond at 100,000 × 100; marking a visible 50 × 20 window takes 0.031 ms. Component re-render counts are not measured.                                                                                                                                                            | **Met in the logic**                   |
| Filter input debounced and cancellable                     | `filtering()` and `globalSearch()` debounce their input (300 ms by default). A server table's read side cancels the previous query through the port's `AbortSignal` (table track).                                                                                                                                                                                                        | **Built; not benchmarked**             |
| 100,000-row dataset virtualised                            | `virtualization()` mounts only the window: a 100,000-row mount and unmount takes 99 ms (mean) in jsdom, most of it TanStack's row model. Scrolling is not measured in jsdom.                                                                                                                                                                                                              | **Met in jsdom; browser not measured** |
| 100+ columns: horizontal virtualisation                    | `virtualization({ columns: true })` windows the columns: 10,000 rows × 100 columns mount in 22 ms (mean) in jsdom. The logic handles 500 columns: filter 1.40 ms, sort 6.55 ms (p50, 10,000 rows), preferences under 1.4 ms.                                                                                                                                                              | **Met in jsdom**                       |
| 1,000,000 remote records: cursor-based, server-side        | The API serves all one million records in 1,000 cursor pages of 1,000 at a p95 of 6.2–6.8 ms per request, 5.7–6.1 s for the full read. Sorting, filtering, search and offset pages stay under 5 ms p95, except a filter so rare that the scan limit spreads it over 11 requests of about 117 ms. No grid feature calls it yet.                                                            | **Met at the API**                     |
| Memory: no unbounded edit history, caches or subscriptions | Tested (see Memory below): 200 mount/unmount cycles leave nothing behind; 10,000 transactions keep 100; CSV, clipboard and import stop at their limits.                                                                                                                                                                                                                                   | **Met (tested)**                       |

## Results

### Client query (`runGridQuery`, `@repo/ui-kit-logic`)

A record: #51 removed the client query engine and its benchmarks, as the API runs every query (`@repo/grid-engine`).

Rows of ten fields: two text, two enum, three number, a boolean, an instant and a multi-value field. The filter has
three conditions (status equals ACTIVE, amount greater than 500,000, region in APAC or EMEA); the search is one word
("chen") over every searchable field; the sort is region ascending, then amount descending; the page query filters,
searches for "a", sorts by `createdAt` descending and takes the first page of 100.

| Rows    | Filter p50 / p99 | Search p50 / p99 | Sort p50 / p99 | Page of 100 p50 / p99 |
| ------- | ---------------- | ---------------- | -------------- | --------------------- |
| 1,000   | 0.18 / 0.37      | 1.26 / 11.0      | 0.68 / 5.51    | 1.47 / 9.79           |
| 10,000  | 2.17 / 9.49      | 15.4 / 50.5      | 9.52 / 38.3    | 19.2 / 57.2           |
| 100,000 | 22.2 / 64.1      | 181 / 228        | 166 / 246      | 228 / 285             |

Wide rows, 10,000 rows (p50 / p99):

| Columns | Filter on the last column | Sort on the last column | Build the field catalogue |
| ------- | ------------------------- | ----------------------- | ------------------------- |
| 100     | 1.16 / 5.52               | 6.23 / 19.9             | 0.049 / 0.18              |
| 500     | 1.40 / 10.8               | 6.55 / 22.5             | 0.251 / 4.11              |

### Filter model and facets

The facet rows are a record too: #51 removed the client facet count and its benchmark, as the API counts facets.

| Benchmark                                                    | p50 ms | p99 ms |
| ------------------------------------------------------------ | -----: | -----: |
| Normalise a query with 100 conditions (500-column catalogue) |  0.194 |   1.07 |
| Simplify a filter of 100 conditions                          |  0.029 |  0.035 |
| Facets of 3 fields under a filter, 1,000 rows                |  0.677 |   1.06 |
| Facets of 3 fields under a filter, 10,000 rows               |   7.02 |   7.28 |
| Facets of 3 fields under a filter, 100,000 rows              |   73.0 |   75.7 |

### Aggregation, grouping and pivot (big.js decimals)

| Rows    | Sum, average, min, max of a decimal column | Group by region, then status (decimal sum and average, money sum, count) | Pivot: region × active down, status across |
| ------- | -----------------------------------------: | -----------------------------------------------------------------------: | -----------------------------------------: |
| 1,000   |                                      0.484 |                                                                     1.96 |                                       1.77 |
| 10,000  |                                       5.19 |                                                                     22.6 |                                       19.1 |
| 100,000 |                                       60.4 |                                                                      308 |                                        235 |

All p50, in ms. p99 stays within 40% of p50 for these: they are steady, and simply linear in the rows.

### Formula engine

| Benchmark                                                                 | p50 ms | p99 ms |
| ------------------------------------------------------------------------- | -----: | -----: |
| 10,000 independent formulas (`=A{n}*2+1`): build and calculate every one  |   92.2 |    106 |
| The same, rows reordered: every formula recalculated                      |   31.2 |   32.4 |
| One edit at the head of a 1,000-cell chain: the whole chain recalculated  |   1.70 |   2.11 |
| One edit at the head of a 1,000-cell chain where one formula reads it     |  0.007 |  0.011 |
| One edit at the head of a 10,000-cell chain: the whole chain recalculated |   25.2 |   29.5 |
| One edit at the head of a 10,000-cell chain where one formula reads it    |  0.036 |  0.067 |

Re-measured at integration, after the fix for the quadratic step (`e80cb955`), with this file alone on the same
machine. That run's verbose table gives the mean, not the p50, so the first column is the mean; before the fix it was
146, 78.2, 2.39 and 70.8 ms for the four whole-sheet and whole-chain rows. Incremental recalculation works: an edit that
one formula reads recalculates that formula only, and the full chain is now about linear: ten times the cells take
about fifteen times as long.

### CSV

| Rows (size)         | Parse in one piece | Parse in 64 KiB chunks | Write in one piece | Write in blocks of 1,000 |
| ------------------- | -----------------: | ---------------------: | -----------------: | -----------------------: |
| 1,000 (74 KiB)      |               1.41 |                   1.55 |               1.22 |                     1.23 |
| 10,000 (736 KiB)    |               16.8 |                   17.8 |               13.1 |                     13.0 |
| 100,000 (7,359 KiB) |                260 |                    146 |                124 |                      119 |

p50, in ms. At 100,000 rows the streaming parser is faster than parsing in one piece (146 against 260 ms, and a max of
149 against 391): one 7 MiB string costs more to collect than 64 KiB pieces.

### XLSX export (ExcelJS)

10,000 rows × 10 columns, values and formulas, through `xlsxExportWriter(createExcelJsWorkbookWriter())`: **349 ms**
p50 (336–351 ms over 5 samples). It runs on an export action, not a state update, so the 16 ms target does not apply.

### Preferences, 500 columns

| Benchmark                                              | p50 ms | p99 ms |
| ------------------------------------------------------ | -----: | -----: |
| Migrate a legacy document (version 0 to 1)             |  0.949 |   1.12 |
| Read a stored document back (parse, validate, migrate) |   1.32 |   1.62 |
| Reconcile with the grid's columns (50 gone, 50 new)    |  0.178 |  0.311 |

### Selection, 100,000 rows × 100 columns

| Benchmark                                                   |   p50 ms |   p99 ms |
| ----------------------------------------------------------- | -------: | -------: |
| Build the layout (index every row and column id)            |     9.04 |     14.5 |
| Select all, and count the cells                             | < 0.0005 | < 0.0005 |
| Extend a range by Shift+click                               | < 0.0005 | < 0.0005 |
| Mark a visible window of 50 × 20 cells                      |    0.031 |    0.037 |
| Select all matching, then exclude 1,000 rows and toggle one |     2.10 |     2.25 |

### Transactions and history, 10,000 rows

| Benchmark                               | p50 ms | p99 ms |
| --------------------------------------- | -----: | -----: |
| Apply 100 transactions of 10 cells each |   52.3 |   64.0 |
| Undo all 100                            |   49.4 |   53.8 |
| Redo all 100                            |   47.9 |   50.4 |
| Record 1,000 steps in a history of 100  |  0.140 |  0.265 |

About 0.5 ms per transaction, undo or redo.

### DataTable in jsdom

Without `virtualization()`, every row is in the DOM:

| Size                 | Mount, then unmount (p50 / p99) | Re-render with every value changed (p50 / p99) |
| -------------------- | ------------------------------- | ---------------------------------------------- |
| 1,000 rows × 10 cols | 177 / 211                       | 90.9 / 136                                     |
| 100 rows × 100 cols  | 163 / 188                       | 83.6 / 100                                     |

With `virtualization()` (the table track, integrated after these runs), only the window is mounted. jsdom lays nothing
out, so the benchmark stubs a 480 × 1,024 viewport with 36-pixel rows, as the virtualisation tests do. Measured at
integration, with this file alone; the run's verbose table gives the mean, not the p50:

| Size                   | Windowed         | Mount the window, then unmount (mean / p99) |
| ---------------------- | ---------------- | ------------------------------------------- |
| 100,000 rows × 10 cols | Rows             | 99.3 / 115                                  |
| 10,000 rows × 100 cols | Rows and columns | 22.4 / 27.8                                 |

The 100,000-row mount is mostly TanStack building the row model for every record; the DOM holds only the window.
These are not frame rates: scrolling at 60 FPS is measured in a browser, separately (Playwright tracing), never in
jsdom.

### One million remote records (`pnpm bench:million`)

The API's generated records (`GRID_FIXTURES_ENABLED=true`, `NODE_ENV=development`) through
`QUERY /grid-fixtures/records`, one request at a time, after 5 warm-up requests, from Node's `fetch` on the same
machine. The first run:

| Scenario                                                         | Requests |      Rows | p50 ms | p95 ms | p99 ms | Max ms | Total s | Reached the end |
| ---------------------------------------------------------------- | -------: | --------: | -----: | -----: | -----: | -----: | ------: | --------------- |
| Every record, newest first, cursor pages of 1,000                |    1,000 | 1,000,000 |    6.0 |    6.8 |    8.5 |   16.7 |    6.14 | yes             |
| Sorted by id, ascending, 200 cursor pages of 100                 |      200 |    20,000 |    0.8 |    0.9 |    1.2 |    3.2 |    0.16 | no              |
| Filtered (ACTIVE in APAC), newest first, 200 cursor pages of 100 |      200 |    20,000 |    2.1 |    2.9 |    3.2 |    4.2 |    0.44 | no              |
| Search "an" in names, 100 cursor pages of 100                    |      100 |    10,000 |    1.1 |    1.7 |    2.0 |    3.1 |    0.12 | no              |
| Rare filter (amount > 999,000), scan-limited cursor pages of 100 |       11 |       972 |  116.9 |  129.7 |  129.7 |  129.7 |    1.20 | yes             |
| Offset pages 9,900 to 9,999 of 100 (the last 10,000 records)     |      100 |    10,000 |    0.8 |    1.0 |    2.4 |    3.1 |    0.08 | no              |

Over three runs the full read's p95 was 6.2–6.8 ms and its total 5.7–6.1 s; the rare filter's p95 was 129–201 ms;
every other scenario stayed under 5 ms p95. The rare filter is slow by design: the API scans at most 100,000 records
per filtered request (`GENERATED_SCAN_LIMIT`), so finding 972 matches in a million takes 11 requests of about 117 ms
each. The API was stopped by its pid after each run, and nothing listened on the port afterwards.

## Memory (§13.5)

Normal tests, in `pnpm test` and at 100% coverage:

| What is required                                | The test                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| No stale listeners, subscriptions or observers  | `packages/ui/src/components/data-table/__tests__/data-table-memory.test.tsx`: 200 mount/unmount cycles, plain and in strict mode, leave no window or document listener, `ResizeObserver` or engine event subscription; every feature setup has its cleanup. A feature that leaks is caught.                                                                        |
| No unbounded undo history                       | `packages/ui-kit-logic/src/data-grid/transactions/__tests__/grid-document-long-session.test.ts`: 10,000 local transactions keep the last 100; a configured limit of 5 keeps 5; in server mode a confirmed transaction leaves nothing pending.                                                                                                                      |
| No unbounded clipboard payloads, CSV or imports | `.../csv/__tests__/csv-limits.test.ts` and `.../import/__tests__/import-limits.test.ts`: the streaming parser stops at its byte and row limits (under 125 MiB of input), an unterminated quote is bounded, a pasted TSV stops at its cell and byte limits, and an import refuses an over-size file without reading it and stops a source that lies about its size. |

Not covered by a test yet: "no repeated expensive aggregation during unrelated state changes" and "no duplicate cached
datasets", which need the grouping and data-source features (Phases 5 and 3) in the component.

## Bundle size (answer 47)

No app renders the new data grid yet: admin and web use the legacy `DataTable` and `Spreadsheet`, and import none of
the new `DataTable`, the cell renderers, ExcelJS, jsPDF or the import worker. So `pnpm budgets` measures a **bundle
probe**: a small page whose entry holds only React, with a button per component that loads it with `import()`, as an
app's route would. Each component's size is its chunk and everything that chunk imports statically, less the page's
main bundle, in gzip bytes (level 9), so shared code is counted for every component that needs it. "Lazy" is what that
code loads with its own `import()`; "worker" is the worker it starts.

| Component               | Measured (gzip) | Budget | Loaded                                                 |
| ----------------------- | --------------: | -----: | ------------------------------------------------------ |
| DataTable               |         22.9 kB |  30 kB | lazily, with its route                                 |
| Cell renderers (all)    |        142.9 kB | 170 kB | lazily, with its route                                 |
| Spreadsheet             |        212.8 kB | 240 kB | lazily, with its route                                 |
| XLSX adapter            |         29.5 kB |  35 kB | lazily                                                 |
| ExcelJS                 |        253.5 kB | 280 kB | lazily, on the first XLSX export or import             |
| PDF renderer            |          1.5 kB |   3 kB | lazily                                                 |
| jsPDF + jspdf-autotable |        137.3 kB | 160 kB | lazily, on the first PDF export                        |
| Import worker           |         37.3 kB |  45 kB | in its own Web Worker; it loads its own ExcelJS lazily |

The budgets are these measurements rounded up with 10–30% headroom: there was no earlier figure to hold them to, so
they guard against growth from here. They live in `packages/quality-gates/src/bundle-budgets.ts`.

Lazy loading, confirmed by the same command:

- In the probe, ExcelJS, jsPDF, jspdf-autotable and the import worker are each only in lazy chunks; the main bundle
  (69.1 kB gzip, React and the page) holds none of them.
- In the built admin (main bundle 433.6 kB gzip) and web (232.8 kB gzip) apps, none of the four is in the build at all.

What makes the cell renderers and the Spreadsheet heavy is shared code, not the components themselves: the renderers'
chunk pulls in a shared chunk of Base UI, date-fns, Floating UI and ICU message formatting (81 kB gzip on its own);
the Spreadsheet carries the grid engine and its features. The Spreadsheet row was measured again when the probe moved
from the legacy Spreadsheet (269.2 kB, budget 300 kB) to the new one (plan 13.5).

### The DataTable at integration (2027-01-01)

The probe's DataTable chunk is `export { DataTable } from "…/components/data-table"`, the package's whole DataTable
entry. So it counts every feature the entry exports, and it grew to 310 kB against its 30 kB budget. The 22.9 kB above
was measured when the DataTable had no features. To separate what the component costs from what the probe adds, the
DataTable was measured alone in the probe, with no other component beside it (gzip, the budget tool's measurement):

| What the route imports               |   Before | After `73882a3b` |
| ------------------------------------ | -------: | ---------------: |
| `DataTable` only                     | 223.3 kB |         162.5 kB |
| `DataTable` and `recordsPreset()`    | 315.4 kB |         269.3 kB |
| `DataTable` and `scorecardPreset()`  |        — |         223.6 kB |
| The whole entry (the probe as it is) | 310.2 kB |         281.4 kB |

One real leak was found: `data-table.tsx` imported the analytics view (group rows, pivot, KPI strip and panels, about
60 kB) statically, so every records table carried it. The analytics features now bring the view in their
configuration (`config.analyticsView`), and a table without them never loads it. The rest of the core is shared code
any DataTable route needs:

- Base UI's menus, dialogs and popovers;
- zod, for the grid's contracts;
- date-fns, for the cell formats;
- TanStack Table and Virtual;
- ICU message formatting and the language packs' binding.

#### The budgets from integration

The DataTable's 30 kB budget was a guess made before the component had any feature, and the cell renderers' 170 kB
came before their last renderers. So the budgets were reset to what the probe measures, plus about 10%. The probe now
has a chunk for each way a route loads the DataTable. These sizes are from one build with every probe in it, so
shared code splits into more chunks than when each was measured alone, and gzip compresses it a little less:

| Probe chunk                                       | Measured (2027-01-01, `de9389a3`) | Budget | Before |
| ------------------------------------------------- | --------------------------------: | -----: | -----: |
| `probe-data-table`: through the entry             |                          358.6 kB | 395 kB |  30 kB |
| `probe-table-core`: the component alone           |                          171.4 kB | 189 kB |      — |
| `probe-table-records`: with `recordsPreset()`     |                          278.2 kB | 307 kB |      — |
| `probe-table-scorecard`: with `scorecardPreset()` |                          235.2 kB | 259 kB |      — |
| `probe-cell-renderers`                            |                          175.2 kB | 193 kB | 170 kB |
| `probe-spreadsheet`                               |                          227.9 kB | 251 kB | 240 kB |

These budgets guard against growth from here. They do not say the sizes are right: the owner can tighten any of
them (answer 47), and the core's 171 kB is the first place to look. `bundle-budgets.ts` gives each budget its
measurement and date.

## Misses and proposals

None of these is fixed in this change: each belongs to another phase or track, and is listed for its owner.

1. **Client query at 10,000 and 100,000 rows.** Search (181 ms at 100k), sort (166 ms) and the full page query
   (228 ms) miss the 16 ms target well before 100,000 rows. Search folds every searchable field's text on every query,
   and sort reads each cell through `readGridCell` on every comparison. Proposals: fold the search text once per data
   version; sort on precomputed keys (decorate, sort, undecorate); and above about 10,000 local rows, run the query in
   a worker or switch to the server-side data source, which the million scenario shows is fast. **Settled by
   ADR-0054:** every table now queries on the server, whatever its size, so the client query is no longer on a table's
   path; the numbers above stay as a record until the client engine is removed.
2. **Formula engine: a quadratic step in recalculation. Fixed at integration** (`e80cb955`). `FormulaEngine.recalculate`
   built its per-sheet list of dirty cells by copying the list on every cell. It now appends in place: the 10,000-cell
   chain went from 71 to 25 ms, the full calculation from 146 to 92 ms and the reorder from 78 to 31 ms.
3. **Grouping and pivot at 100,000 rows** (308 and 235 ms). Linear and steady, but over any interactive target. Group
   on the server, or in a worker, for datasets that size.
4. **Virtualisation in a browser.** `virtualization()` is integrated, and its jsdom mounts are under "DataTable in
   jsdom". The 60 FPS target needs a browser (Playwright tracing), which is measured separately.
5. **Initial render in a browser.** The 100 ms target needs a browser measurement of a built page; jsdom cannot give it.
6. **Filter input debounce.** To build with the filter UI, cancelling the previous request through the query port's
   `AbortSignal`.
7. **Rejected transactions.** `GridDocument` keeps a rejected transaction's issue until it is dismissed. That is
   bounded by the user's actions, not by a limit; worth a cap when the issues UI is built.
