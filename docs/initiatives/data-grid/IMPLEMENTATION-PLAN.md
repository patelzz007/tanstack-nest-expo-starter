# Data grid ecosystem: implementation plan

Issue: [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51). The issue body (58 answers), the
specification ([DATA-GRID-IMPLEMENTATION-SPEC.md](DATA-GRID-IMPLEMENTATION-SPEC.md)) and the owner's Phase 0 answers
([OWNER-ANSWERS-PHASE0.md](OWNER-ANSWERS-PHASE0.md)) are the requirements. Later answers win over earlier ones, and
answers win over the spec. This file records how the work is split and checked. Progress, with evidence, is in
[PROGRESS.md](PROGRESS.md).

Branch `task/data-grid`, from `main` at `3a6d0ec2` (#49 and #50 merged). One pull request for everything (answers 1, 2
and 7). Commits stay local until every phase is done (Phase 0 answer 12): nothing is pushed and no pull request is
opened before then.

## How each task is run

- Phase → subphase → task → subtask → verification → documentation (spec §12).
- Test first: every behaviour starts with a test that fails (rule 11, the `tdd` skill).
- One atomic, conventional, path-scoped commit per task (`git commit -m "…" -- <paths>`), with its tests. Each message
  names `#51`.
- After each task, this plan and [PROGRESS.md](PROGRESS.md) are updated in the same commit or the next one.
- The gates: 100% statements, branches, functions and lines; `pnpm strict` "no change from the baseline"; no `any`,
  `unknown`, `never`, `as`, `!`, `typeof` expressions, `in`, `Array.isArray`, numeric indexing or suppression comments;
  explicit return types and a doc comment on every function. A phase is done only when `pnpm ci:local` exits 0.
- Stop and report on any stop condition of spec §16.

## Who builds what

The work runs as parallel tracks, each in its own worktree and branch, rebased onto `task/data-grid` by the
coordinator in order. Each track keeps its own log; this plan records the outcome. A track builds against the ports
and contracts Phase 1 defines, and Phase 1 implements none of the tracks' areas.

| Track          | Owns                                                                                                                                                                                                     |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core (Phase 1) | `@repo/contracts` grid schemas; the domain core, ports and edge adapters in `ui-kit-logic/src/data-grid/`; the engine in `packages/ui/src/internal/data-grid/`; the minimal `DataTable`; the legacy move |
| Dependencies   | jsPDF and jspdf-autotable, big.js, fast-check, ExcelJS (`task/data-grid-deps`, `087a8dea`)                                                                                                               |
| CSV            | `ui-kit-logic/src/data-grid/csv/` (ADR-0043)                                                                                                                                                             |
| Formulas       | `ui-kit-logic/src/data-grid/formulas/` (ADR-0047)                                                                                                                                                        |
| Decimal        | `ui-kit-logic/src/data-grid/{aggregation,pivot,money}/` (ADR-0040)                                                                                                                                       |
| Export         | `ui-kit-logic/src/data-grid/export/` and the `packages/ui` PDF, XLSX and JSON adapters (ADR-0041, ADR-0042)                                                                                              |
| Format         | `ui-kit-logic/src/data-grid/format/` (ISO 4217 minor units, viewer-zone dates; ADR-0038, ADR-0040) and the SVG cell renderers in `packages/ui`                                                           |
| Sheet          | `ui-kit-logic/src/data-grid/{selection,keyboard,transactions}/`: cell and range selection, the all-matching row scope, the Excel-style key map, transactions and history (ADR-0046)                      |
| Preferences    | `ui-kit-logic/src/data-grid/preferences/` and the web storage adapters: versioned preferences, migrations, saved views (ADR-0035)                                                                        |
| Visual         | The Playwright harness (ADR-0045)                                                                                                                                                                        |

The decisions are in [ADR-0030](../../decisions/ADR-0030-data-grid-engine.md) to
[ADR-0050](../../decisions/ADR-0050-reui-data-grid-not-vendored.md). The target architecture is in
[DATA-GRID-ARCHITECTURE.md](DATA-GRID-ARCHITECTURE.md); the fate of every existing module and consumer is in
[DATA-GRID-MIGRATION-PLAN.md](DATA-GRID-MIGRATION-PLAN.md).

## Status

| Phase | Name                                        | Status                                                 |
| ----- | ------------------------------------------- | ------------------------------------------------------ |
| 0     | Discovery and audit                         | Done (gate approved 2027-01-01)                        |
| 1     | Core engine and public contracts            | Done (ci:local exit 0)                                 |
| 2     | Basic capabilities, first `DataTable`       | 2.1 to 2.3 done; 2.4 harness; 2.5 web                  |
| 3     | Advanced filtering and query infrastructure | 3.1 to 3.6 done                                        |
| 4     | Advanced column and row management          | 4.1 to 4.6 done                                        |
| 5     | Grouping, aggregation and pivoting          | 5.1 and 5.2 done                                       |
| 6     | Spreadsheet selection and interaction       | 6.1 to 6.5 done                                        |
| 7     | Spreadsheet editing and transactions        | 7.1 to 7.6 done                                        |
| 8     | Formula engine                              | 8.1 done (formulas)                                    |
| 9     | Analytics and visual rendering              | 9.1, 9.2 done; 9.3 partly                              |
| 10    | Import and export                           | 10.1 to 10.3 and 10.5 done                             |
| 11    | Presets and showcase scenarios              | Done                                                   |
| 12    | Cross-platform and accessibility            | 12.1, 12.3, 12.4 done; 12.2 partly                     |
| 13    | Hardening, migration and removal            | Done: 13.1–13.7; `pnpm ci:local` exits 0 at `eeb3d82d` |

## Phase 0: discovery and audit (done)

Read-only audit at `cdb962f7`. Deliverables: [DATA-GRID-AUDIT.md](DATA-GRID-AUDIT.md),
[DATA-GRID-ARCHITECTURE.md](DATA-GRID-ARCHITECTURE.md), [DATA-GRID-MIGRATION-PLAN.md](DATA-GRID-MIGRATION-PLAN.md),
[DEPENDENCY-DECISIONS.md](DEPENDENCY-DECISIONS.md), the ADRs, and the drafts in
[`packages/ui/docs/data-grid/`](../../../packages/ui/docs/data-grid/README.md). Exit criterion met: every existing
capability has a disposition (migration plan §1). The owner approved the gate with twelve answers.

- 0.1 Commit the Phase 0 documents. **Verify:** `pnpm format:check`; every relative link resolves.

## Phase 1: core engine and public contracts

Exit criterion: a minimal `DataTable` can be created with no optional feature, is tested, and renders on the server.

- **1.1 Wire contracts** (`packages/contracts/src/grid.ts`, ADR-0034). **Done** in `d03daef0`.
  - 1.1.1 `GridSortSchema`: column id, explicit direction (`asc`, `desc`) and explicit null order (`first`, `last`).
  - 1.1.2 The filter expression: `GridFilterConditionSchema` (field, typed operator family and value; epoch ms for
    instants, `YYYY-MM-DD` for date-only values) and `GridFilterGroupSchema` (`and`/`or`, nested), **bounded** at
    `GRID_FILTER_MAX_DEPTH` (4) levels, `GRID_FILTER_MAX_CHILDREN` (20) children per group and
    `GRID_FILTER_MAX_CONDITIONS` (100) in all, so a deeper input fails without recursion.
  - 1.1.3 `GridPaginationSchema` (offset or cursor), `GridQuerySchema` (sorting, filter, search, pagination, grouping,
    each bounded), and `GridPageSchema(row)` (`rows`, `total` or `null`, `nextCursor`).
  - **Verify:** contract tests for every operator family, each bound and each rejection; the types infer without casts.
- **1.2 Domain core** (`packages/ui-kit-logic/src/data-grid/`, ADR-0034, ADR-0039)
  - 1.2.1 to 1.2.4, and the `GridWarning` values of 1.2.5: **done** in `338d95bf`. The command base type is
    `GridCommandBase<TType>` (`type`, `commandId`); the ids a command touches belong to each concrete command.
  - 1.2.1 `@repo/ui-kit-logic` depends on `@repo/contracts` (both run on all three runtimes). `GridResult<T, E>`:
    errors are values.
  - 1.2.2 `createGridQuery(input)`: the query value object, parsed with the contract (invariants at construction); a
    failure is a `GridResult` error, never a throw.
  - 1.2.3 The write side's base types: `GridCommand` (a typed object with a `type` and the ids it touches) and
    `GridCommandResult` (`applied`, `rejected`, `conflict`). The concrete commands, transactions and history belong to
    the sheet track.
  - 1.2.4 The selection-state slice type (`GridRowSelection`: explicit ids, or all matching a query key minus excluded
    ids), which the sheet track implements.
  - 1.2.5 Stable ids: `assertUniqueGridRowIds` and `assertUniqueGridColumnIds` **throw** on a duplicate (Phase 0
    answer 7); `GridWarning` values (`code`, message) for everything else.
  - 1.2.6 Feature registration logic: `GridFeatureId`, a descriptor (`id`, `requires`), and `resolveGridFeatures`: a
    missing dependency or a repeated feature **warns** and turns the feature off, cascading (answer 30).
  - 1.2.7 Introspection (`has`, `list`, `disabled`), the typed event bus (CORE-012) and the lifecycle (setup and cleanup
    per feature, idempotent).
  - 1.2.8 State ownership: `pickGridSlice` precedence (slice prop, then `state`, then the grid's store) and the change
    event (`slice`, `source`).
  - **Verify:** unit tests at 100%; a listener count proves cleanup.
- **1.3 Ports and edge adapters** (`ui-kit-logic/src/data-grid/ports/`, `…/adapters/`). **Done** in `338d95bf`.
  - 1.3.1 Read side `GridQueryPort<TRow>`; write side `GridCommandPort`; `GridPreferencesStore` (implemented by the
    preferences track); `GridClipboard` (sheet track, Phase 6); `GridClock`; `GridTimeZoneSource` (format track,
    Phase 9); `GridWarnings`.
  - 1.3.2 The adapters Phase 1 needs: `consoleGridWarnings`, `createMemoryGridWarnings`, `systemGridClock`,
    `createFixedGridClock`, and `createArrayGridQueryPort` (a local array, paged; sorting and filtering arrive with
    their features).
  - **Verify:** each adapter tested against its port; no DOM global used.
- **1.4 Guardrails** (`vite.config.ts`, `packages/quality-gates/src/__tests__/lint-boundaries.test.ts`). **Done** in
  `b6dcc75d`; the domain set also refuses TanStack's React adapters, both kits and `@repo/query`.
  - 1.4.1 `UI_HAS_NO_DATA_ACCESS`: `packages/ui/src/**` refuses `@repo/query`, TanStack Query, TanStack Router and
    TanStack Start.
  - 1.4.2 `DOMAIN_IS_FRAMEWORK_FREE`: `packages/ui-kit-logic/src/data-grid/**` refuses React, React DOM and React Native.
  - **Verify:** a lint sample for each set fails as expected; `pnpm lint` clean.
- **1.5 The legacy move** (ADR-0031). **Done** in `f41dc4ca`.
  - 1.5.1 Move `components/data-table.tsx`, `components/spreadsheet.tsx` and `components/data-grid/` (with their tests)
    to `packages/ui/src/components/legacy/`. Update every consumer in the same commit: the kit's internals and
    examples, the web and admin todos, the admin showcase (catalog modules, docs, generated files) and the lint
    exception for `data-grid-table-virtual.tsx`.
  - **Verify:** no test changes except import paths; the showcase generator's check is current; the affected suites
    pass.
- **1.6 Engine core** (`packages/ui/src/internal/data-grid/`, ADR-0030, ADR-0032, ADR-0033). **Done**: the domain
  half (1.2.5 to 1.2.8) in `c68657d5`, the engine in `1918b178`.
  - 1.6.1 `GridTableFeatures` (TanStack's `TableFeatures` with our `columnMeta`), `GridFeature` (the logic descriptor
    plus the TanStack features it registers and an optional `setup`), and the composition of the TanStack `features`
    object from the active features only.
  - 1.6.2 `useGridState`: one store per grid, a controlled pair per slice and the whole-state pair, passed to TanStack
    resolved.
  - 1.6.3 `useGrid`: features resolved and warned, ids checked, TanStack table built, lifecycle run after mount and
    cleaned up on unmount, introspection and events on the handle. A new feature list remounts the table.
  - **Verify:** a grid with `features={[]}` registers no optional TanStack feature; a feature with a missing dependency
    warns and is off; setup and cleanup counted; duplicate ids throw.
- **1.7 Minimal `DataTable`** (`packages/ui/src/components/data-table/`). **Done** in `ff7926cd`. The state pairs
  reach `DataTable` with its first stateful feature in Phase 2: with no optional feature there is no slice to control,
  and `useGridState` is built and tested.
  - 1.7.1 `DataTable` with `data`, `columns`, `getRowId`, `features` (default none), the state pairs, `warnings` and an
    accessible name; semantic `<table>` markup; the port types re-exported from the entry; an explicit `exports` entry.
  - **Verify:** component test with axe; `renderToString` renders the same markup as the client's first render.
- **1.8 Documentation:** this plan and [PROGRESS.md](PROGRESS.md) per task; the guides in `packages/ui/docs/data-grid/`
  for the code that exists; ADR-0049 recorded in the project profile. **Verify:** `pnpm format:check`; links resolve;
  `pnpm ci:local` exits 0.

## Phase 2: basic capabilities, first `DataTable`

Exit criterion: the existing essential record-management use cases work through the new `DataTable`, and the web and
admin todos use it.

- **2.1 Features**, each as (a) descriptor and options schema, (b) state slice and controlled pair, (c) slots, (d) keys,
  (e) tests including "off registers nothing": `sorting()` (cycle, multi, null order, priority badges), `filtering()`
  (column filters with the existing select, multi-select and date-range editors), `globalSearch()` (debounced),
  `pagination()` (offset), `columnVisibility()`, `columnOrdering()`, `columnSizing()` (resize maths and auto-size from
  the table engine), `rowSelection()` (explicit ids), `rowActions()`, `density()` (compact, default, spacious;
  `comfortable` renamed `default`, Phase 0 answer 10). **Verify:** per-feature tests; the moved engine tests keep their
  behaviour.
  **Done** (table track): every feature listed, and `keyboardNavigation()`, `rowStatus()`, `sideSheet()` and the
  column helpers besides. See ADR-0031 "As built (table track)".
- **2.2 Rendering:** one renderer (head, body, footer) from the table engine; loading, error, empty and no-result
  states; `aria-rowindex` from the display order (audit D2, test first); `"use no memo"` on render modules (ADR-0037).
  **Verify:** jsdom tests with axe.
  **Done** (table track): one renderer through the engine, with the read port's loading, refreshing, stale, error
  and empty states.
- **2.3 Entry:** toolbar, pager, mobile cards and `recordsPreset()` in `components/data-table/`. **Verify:** component
  tests (spec §11.2 for these features); server render.
  **Done** (table track), with `minimalPreset()`.
- **2.4 Visual regression** (visual track, ADR-0045): Playwright harness, `pnpm test:visual`, a separate CI job, first
  baselines (light, dark, three densities, empty, loading, error). **Verify:** the job passes against committed
  baselines.
  **Harness done** (visual track, `2068aae5` to `42bea4a1`): 8 tests, five screens and three axe scans, with darwin
  baselines. Still to do: the Linux baselines, from the first CI run; the empty, loading and error screens, which need
  the Phase 2 renderer; and renaming `comfortable` to `default` in the baselines' names when `density()` lands.
- **2.5 Migrate the todos** (web, admin `todo-table.tsx`, `utils/table-query.ts`). **Verify:** their tests and SSR
  tests pass. **Web done** (wiring track): the web todos page is on the new `DataTable`, with `source={port}`,
  faceting, URL state, export, selection, bulk and row actions, and cards. The admin todos remain.
- **2.6 Migrate** the admin `examples/data-table/*` that use only Phase 2 features; regenerate the showcase.

## Phase 3: advanced filtering and query infrastructure

Exit criterion: the same results for every supported operator on the client and the server.

- **3.1 Query model:** `normalizeGridQuery` (documented rules, idempotent), `gridQueryKey` (stable), and the filter
  row evaluator with explicit null rules. **Verify:** fast-check: `parse(serialize(q))` equals `normalize(q)`;
  normalisation is idempotent; the evaluator agrees with a simplified tree.
  **Done** (query track): `planGridQuery` in `@repo/contracts`, `normalizeGridQuery`, `simplifyGridFilter`,
  `gridQueryKey` (the match identity) and `gridViewKey` (the whole view), the client evaluator and `sortGridRows`.
  Round 2 removed the client evaluator and `sortGridRows`: every query runs on the server, in `@repo/grid-engine`
  ([ADR-0054](../../decisions/ADR-0054-data-grid-queries-on-the-server.md),
  [ADR-0056](../../decisions/ADR-0056-grid-engine-one-executor.md)).
- **3.2 Features:** `filterBuilder()` (the `components/filters` builder connected), `quickFilters()`, `faceting()`
  (client counts; server facets through the read port), filter chips.
  **Logic done** (query track): quick filters, presets, filter commands, chips with removal paths, named filters, and
  facets that leave out each field's own filter. Not built: the `filterBuilder()`, `quickFilters()` and `faceting()`
  features in the engine.
  **Done** (wiring track): `filterBuilder()`, `filterChips()`, `quickFilters()` and `faceting()` in the engine. The tree
  is stored in `columnFilters` as `__filter` (ADR-0033).
- **3.3 Data source:** `gridSource(endpoint)` in `@repo/query`, which gains a dependency on `@repo/ui-kit-logic`
  (Phase 0 answer 3): `AbortSignal`, offset and cursor pages, unknown totals, refresh, stale flag, retry only when
  asked (ADR-0012), prefetch. **Verify:** `@repo/query` tests; an older answer never overwrites a newer one.
  **Done** (query track): `createGridQueryAdapter`, `gridEndpointSource`, `createGridFacetAdapter`,
  `createGridCommandAdapter` and `gridBulkChange`. `@repo/query` compiles with bundler resolution.
- **3.4 Backend:** the todos grid endpoint as the reference (answer 33), validated with `GridQuerySchema` and translated
  in the API's own query code (never SQL from the client); the test-only generated-records endpoint (answer 34),
  refused unless a test flag is set. **Verify:** API e2e tests per operator; the same cases against the client
  evaluator; the endpoint absent from a production build.
  **Done** (api track): `QUERY /todos/grid` with facets, CSV export and bulk commands; the million-row fixture behind
  `GRID_FIXTURES_ENABLED`, which production refuses ([ADR-0052](../../decisions/ADR-0052-data-grid-server-translation.md)).
- **3.5 URL state:** `urlState({ router })` over a `GridRouter` port; web and admin adapters in
  `features/todos/infrastructure/` (ADR-0014). **Verify:** route tests; SSR renders the filtered page.
  **Adapters done** (query track): the versioned URL codec, `createMemoryGridUrlState`, and `useGridUrlState` in
  `apps/web/src/lib/` and `apps/admin/src/lib/`. Not built: the `urlState()` feature, and the todos screen on it.
  **Done** (wiring track): `urlState()`, read into the first state through `GridFeature.initialStateOf` (ADR-0032); the
  web todos screen is on it, and the server renders a linked page.
- **3.6 Saved filters and views** (preferences track, ADR-0035): versioned preferences with migrations (including
  `comfortable` → `default`), personal saved views (answer 36), the memory, `localStorage` and `sessionStorage`
  adapters of `GridPreferencesStore`; unknown saved columns warn and are dropped. Then `savedViews()` in the engine.
  **Domain, adapters and hook done** (preferences track, `a8d9338b` to `709970a8`). The hook is `useGridPreferences`.
  What remains is `savedViews()` in the engine and wiring `DataTable` to the hook.
  **Done** (wiring track): `savedViews()` and `savedFilters()`, the picker and the saved-filter menu; the depth bound
  applies to each value (ADR-0035).
- **3.7 Migrate** the `examples/filters/*` that pair a filter bar with a table.

## Phase 4: advanced column and row management

Exit criterion: column and row operations work alone and together.

- **4.1** `columnPinning()`, `columnGroups()` (nested, collapsible), auto-size, reset layout, layout presets.
- **4.2** `expanding()` (tree rows), `detailPanel()`, `rowPinning()`, `rowReorder()` (dnd-kit and keyboard).
- **4.3** `bulkActions()` over the selection scope of the sheet track: explicit ids, excluded ids, all matching tied to
  `gridQueryKey`, reset on a filter change, and a count confirmation before an all-matching action (answer 56). Audit
  D1 test first. Bulk actions are `GridCommand`s sent through `GridCommandPort`.
  **The scope logic is done** (sheet track: `d7315f9e`, and `d921bd4b`, which makes Phase 1's `GridRowSelection` this
  `SelectionScope`). `planBulkAction` asks for a `{ queryKey, count }` confirmation. **Done** (table track):
  `bulkActions()` over that scope, keyed by `gridQueryKey`.
- **4.4** `draftRows()`, duplication, soft delete and restore as consumer commands with grid states.
- **4.1, 4.2 and 4.4 done** (table track).
- **4.5 Integration:** pinning + resizing + horizontal scroll; tree + selection + keyboard.
  **Done** (table track, the §11.5 tests).
- **4.6 Virtualisation** (ADR-0048): two-dimensional, one renderer composing DnD and pinning.
  **Done** (table track): one `tbody` per windowed row (ADR-0048 "As built (table track)").
- **4.7 Migrate** the matching admin examples.

## Phase 5: grouping, aggregation and pivoting

Exit criterion: grouping and pivot results are deterministic and match reference datasets.

- **5.1 Logic (decimal track):** aggregation with big.js (sum, average, min, max, count, distinct, median, % of total,
  running total, weighted average, custom; explicit empty, null, invalid, large and divide-by-zero rules), money in
  integer minor units, pivot (several dimensions and values, totals, no silent loss, versioned config). **Verify:**
  fast-check for order independence and record conservation; hand-computed reference datasets.
  **Done** (decimal track, `09702aca` to `895003f1`), with grouping and the server aggregation port and its
  in-memory adapter. `GridDecimal` became the one big.js wrapper (`cdeffa0d`), and money reads ISO 4217 through
  `iso4217CurrencyMinorUnitLookup` (`4a5602b4`). The server aggregation schemas are in `@repo/contracts` since
  `e068d378`.
- **5.2 Features:** `grouping()`, `aggregation()`, `totals()`, `pivoting()`, server aggregation through the read port.
  **Done** (analytics track): the four features over the domain's group tree, a local or server pivot, and
  `analyticsPreset()` and `pivotPreset()`. A test checks the sums by hand over 10,000 rows.
- **5.3 Integration:** grouping + aggregation + virtualisation.
  Waits for the table track: the analytics body is not virtualised yet.

## Phase 6: spreadsheet selection and interaction

Exit criterion: standard selection and clipboard operations work reliably.

- **6.1 Logic (sheet track):** cell and range selection, multi-range, anchor and focus, the Excel-style key map with Cmd
  on macOS and Ctrl elsewhere (answer 51; audit D12 test first).
  **Done** (sheet track: `0c4f7022`, `401759f5`, `a1bf06c2`, `4f583683`, `ae1e3aeb`; guide `cbba8e02`). The paste
  previews, copy and cut over the selection (`56dbdfb2`) are 6.3's logic.
- **6.2** Move the spreadsheet pointer, keyboard and surface into `internal/data-grid/interactions/`; row and column
  selection; selection by id across virtual rows.
  **Done another way** (spreadsheet track): the keyboard and pointer are view adapters in
  `internal/data-grid/features/spreadsheet/`, with their own row window (`use-spreadsheet-virtualizer.ts`; Phase 13 may
  unify it with the table track's).
- **6.3** `clipboard()` through `GridClipboard`: TSV and plain text only (answer 50); the CSV scanner of the CSV track;
  paste preview; a size bound (audit D15); the `navigator.clipboard` adapter.
  **Done** (spreadsheet track): the browser's `GridClipboard` adapter, plain text through the Clipboard API, with paste
  validation.
- **6.4** `components/spreadsheet/` entry, `planningPreset()`, A1 headers.
  **Done** (spreadsheet track): `@repo/ui/components/spreadsheet` with `spreadsheetPreset()`. The legacy `spreadsheet`
  showcase slug still shows the old component; Phases 11 and 13 point it at this one.
- **6.5 Interaction suite** (spec §11.3 steps 1–5, 12, 13), macOS and Windows/Linux keys tested apart.
  **Done** (spreadsheet track): ten component suites cover the 15 sequences of §11.3, with the two key sets apart.

## Phase 7: spreadsheet editing and transactions

Exit criterion: editing stays consistent after validation failures, server rejection and undo/redo.

- **7.1 Logic (sheet track, ADR-0046):** a transaction is the set of cell changes of one `GridCommand`; history 100,
  configurable (answer 48); compensating commands for changes the server accepted. **Verify:** fast-check: undo then
  redo restores the state over long sequences.
  **Done** (sheet track: `67cbee23` to `a4c20c94`, `9fb4b7e3`, `9851328c`; guides `426c95c6`). Transactions are sent
  through Phase 1's `GridCommandPort` since `6b2d7500`.
- **7.2** `editing()`, `validation()` (sync and async), `history()`; optimistic editing with save marks; conflicts
  reported by `GridCommandPort` (answer 37).
  **Done** (spreadsheet track): the `SpreadsheetWorkbook` aggregate and its controller. Server failures roll back and
  are listed as document issues with recovery actions.
- **7.3** `fillHandle()`; **7.4** `formatting()` (renderers of the format track); **7.5** `sheets()` (answer 32).
  **Done** (spreadsheet track): fills (Ctrl/Cmd+D and R, the handle), cell formats, and sheets with names.
- **7.6 Interaction suite** steps 6–11, 14, 15; **7.7 Migrate** the Spreadsheet examples.
  7.6 **done** with 6.5's suites; 7.7 not started.

## Phase 8: formula engine

Exit criterion: supported formulas pass parsing, evaluation and dependency tests.

- **8.1 Logic (formulas track):** parser and evaluator in `ui-kit-logic/src/data-grid/formulas/`, references by row and
  column id (audit D8), bounds (D9), dependency graph, incremental recalculation, cycles, error values, named ranges,
  sheet references, big.js in SUM and AVERAGE. **Verify:** fast-check round trips; graph recalculation equals a full
  evaluation.
  **Done** (formulas track, `c3d3a901` to `60511200`), with `#CYCLE!` for cycles and typed records as a formula
  sheet. The numbers go through `GridDecimal` since `cdeffa0d`.
- **8.2** `formulas()` feature and the formula bar.

## Phase 9: analytics and visual rendering

Exit criterion: every renderer works with generic typed data and no business dependency.

- **9.1 Logic (format track):** number, currency (any ISO 4217 code, minor-unit table), percentage, and dates in the
  viewer's time zone (ADR-0038).
  **Done** (format track, `b5ffbdf3` to `661c1323`), with custom patterns, the column format value object,
  conditional rules that resolve to semantic tones, and KPI value objects. Since `a5abf49b`, the zone is read through
  Phase 1's `GridTimeZoneSource`.
- **9.2 Renderers (format track):** `components/data-table-cells/`, SVG on `chart-marks.tsx` (answer 55), each with axe
  and WCAG 2.2 AA (answer 58).
  **Done** (format track, `dbdcbe24` to `bbc7af7d`): sixteen renderers and a typed registry, in
  `components/data-table-cells/` (see "Changes after the plan"). The cells2 track added the check, rank, chips and
  strip renderers (twenty in all) and the gauge, bullet, split, stacked, dots, range-band and dot-matrix variants.
- **9.3** `conditionalFormatting()` and `summaryBand()`; the `GridTimeZoneSource` web adapter and the apps' `tz` cookie
  (ADR-0038). **Verify:** server render and first client render match with and without the cookie.
  **Partly done** (analytics track): `conditionalFormatting()` in the design system's tones, and `analytics()` with a
  key-figure strip and a lazy chart panel. Not built: the web `GridTimeZoneSource` adapter and the `tz` cookie.
- **9.4 Migrate** the admin recipes (KPI, heatmap, conditional formatting, cohort, schedule matrix).

## Phase 10: import and export

Exit criterion: round-trip and security tests pass.

- **10.1 CSV (CSV track):** parser and writer with the formula guard (ADR-0043). **Done** (CSV track, `dc430bcb` to
  `20d392f6`), with TSV clipboard paste and copy on the same scanner. The worker host and the import feature are 10.3.
- **10.2 Export model, XLSX, PDF, JSON (export track):** the ExcelJS adapter (ADR-0041); jsPDF in `ui-kit-logic`, loaded
  on demand (ADR-0042). **Done** (export track, `b05ed221` to `37ace742`, and the integration commits to `3e1cb85b`;
  ADR-0051). CSV goes through the same export and import ports. The jsPDF adapter is the entry
  `@repo/ui-kit-logic/table-pdf`.
- **10.3** `exporting()` (current page, selected, all matching through the consumer's server export, answer 38) and
  `importing()` (preview, mapping, inference, validation, row errors, progress, cancel, a Web Worker with 100 MB and
  500,000-row limits, answer 49).
  **Logic done** (export track): the import pipeline, mapping, inference, validation, the error report and the Web
  Worker host. Not built: the `exporting()` and `importing()` features in `DataTable`.
  **Done** (wiring track): `exporting()` (menu and dialog) and `importing()` (the dialog) in `DataTable` (ADR-0051).
- **10.4 Migrate** `apps/admin/src/features/todos/components/export-todos.tsx` and the CSV-import recipe.
- **10.5 Integration:** pivot + export. **Done** (wiring track, spec §11.5).

## Phase 11: presets and showcase scenarios

Exit criterion: all 30 reference scenarios run on the shared ecosystem without engine changes.

- **11.1** Generic presets in `packages/ui` ([PRESETS.md](../../../packages/ui/docs/data-grid/PRESETS.md)).
  **Done** (demo-b and demo-a tracks): `scorecardPreset`, `financialPreset`, `matrixPreset`, `crmPreset`,
  `inventoryPreset` and `reviewQueuePreset`, beside `minimalPreset` and `recordsPreset`. Each takes its features'
  options and leaves out the parts PRESETS.md names that are not built, rather than faking them.
- **11.2** Seeded sample-data generators, showcase only (answer 25), `en-MY` and MYR (answer 27).
  **Done** (demodata track, `50472eae` to `49eca065` on its branch): a seeded toolkit and the data of all 42 scenarios
  in `apps/admin/src/features/showcase/sample-data/data-grid/`, which no app page imports. (Round 2 moved the data to the API's JSON files and deleted the generators.) PRESETS.md holds the 42
  scenario specifications.
- **11.3** The 30 ReUI-inspired scenarios and the 12 extras as admin showcase examples, each with an axe scan.
  **Done.** The 12 extras (demo-c track): E1 to E12 as business scenarios, three of them as cards in the mobile
  showcase. Scenarios 16 to 30 (demo-b track) and 1 to 15 (demo-a track), on `DataTable`, or on `Spreadsheet` for the
  six workbooks (6, 7, 15, 19, 26, 28).
- **11.4** The 34 free ReUI-style examples rebuilt on the new `DataTable` and shown in the showcase (Phase 0 answer 4).
  **Done** (free track): `data-table-free-01` to `-34`, 31 on `Spreadsheet`. The 34 ReUI originals and the upstream
  mirror's data-grid are deleted (answer 5). At integration, 22 gained `faceting()`, 24 and 26 `exporting()`, and 28 and
  34 the kit's array port.

## Phase 12: cross-platform and accessibility

Exit criterion: no browser-only dependency leaks into shared or native entry points.

- **12.1** A React Native bundle check of the `ui-kit-logic` entry in `packages/quality-gates`.
  **Done another way** (native track): lint refuses browser globals in `contracts` and `ui-kit-logic`, and the Hermes
  array and Intl gaps in shared and phone code, and Jest loads the domain under a Hermes-like runtime. Integration
  also ran `expo export --platform android`, which found jsPDF in the root entry (now `@repo/ui-kit-logic/table-pdf`).
- **12.2** Native internals use the shared logic; props unchanged; the mobile showcase shows what native can (answer 26).
  **Partly done** (native track): Hermes-safe number formatting, `SelectionScope` in the native `DataTable` (without
  exclusions: `selectAllPages` stays a boolean), empty values last, an AsyncStorage `GridPreferencesStore`, a React
  Native `GridTimeZoneSource`, and the examples `data-table-15` and `data-grid-35`. See NATIVE-COMPATIBILITY.md.
- **12.3** Keyboard-only, focus, announcements, high contrast, reduced motion, RTL with a test-only locale (answer 54).
  **Done** (a11y track): keyboard-only tasks for DataTable and Spreadsheet, focus return, one polite region for the
  row states, forced-colours outlines and fills, reduced motion, RTL from the first render; ACCESSIBILITY.md. ADR-0031
  and ADR-0048 record its decisions.
- **12.4** Every label in the four packs; localised errors.
  **Done** (a11y track, then integration): every grid family in en, ms, zh-Hans and ta through `localisedGridFeature`.
  At integration the wiring features were bound too: filter builder, chips, quick filters, saved views and filters,
  export, import and its error report.

## Phase 13: hardening, migration and removal

Exit criterion: every gate passes and no consumer is left on old code.

- **13.1** The full integration suite (spec §11.5). **13.1 done**: the §11.5 flows in
  `components/data-table/__tests__/integration/` (filter, sort and page; tree, selection and keyboard; the builder's
  server race; the address with saved views; keyboard-only records and analytics; right to left), and the final
  `pnpm ci:local` at `eeb3d82d`, exit 0. **13.2** Benchmarks with `vitest bench`, results in
  `PERFORMANCE.md` (answer 46). **13.3** Bundle budgets that warn (answer 47). **13.4** Security review.
  **13.2 and 13.3 done** (bench track; [ADR-0053](../../decisions/ADR-0053-data-grid-performance-measurement.md)):
  `pnpm bench`, `pnpm bench:million` and `pnpm budgets`, none of which `pnpm ci:local` runs. At integration the
  formula engine's quadratic step was fixed and the virtualised mounts were added. The DataTable probe's one leak, the
  analytics view imported by every table, was fixed in `73882a3b`: the component alone went from 223.3 kB to 162.5 kB
  gzip. Then `e63c1ccc` gave the probe a chunk per way a route loads the DataTable and set each DataTable, cell and
  Spreadsheet budget to its measured size plus about 10%; the old 30 kB was a guess from before the DataTable had
  features, and the owner can tighten any budget (PERFORMANCE.md). **13.4 done** (integration): `SECURITY.md`
  (`f41a6713`) records each of spec §10's controls with its code and tests. The review fixed three gaps, test first:
  the Spreadsheet's copy now guards text a spreadsheet would run (`0b421820`), the address's grid parameters are
  size-bounded before they are read (`18ed5348`), and a test shows a paste's HTML is never read (`19c8370b`).
- **13.5** Migrate every remaining consumer; regenerate both showcases.
  **Consumers done** (migrate track): the admin todos and every showcase example on the new `DataTable` or
  `Spreadsheet`, with MIGRATION.md's first draft. The regeneration waits until the last joins. **Done**: todo-a and todo-b joined without their regenerations, then
  one regeneration for both showcases (`7b4a09cf`). After the DataTable polish and the native-select replacement
  joined, the admin showcase was regenerated once more (`90066b20`).
- **13.6** Delete `components/legacy/`, `internal/{table-engine,data-table,spreadsheet}/`, `lib/table/`, the superseded
  `ui-kit-logic` table and spreadsheet files, and the upstream data-grid mirror: its files, manifest entries and
  examples (Phase 0 answer 5, ADR-0050). **Verify:** a grep for every old export finds nothing; `pnpm ci:local` exits 0.
  **Done** (integration): the mirror in `6d7b641e`; the old code in `6067a97e` and the label families in `50a5ea91`, after
  `246d9996` moved the one class the saved views took from it. A grep of the code for every name only the deleted files
  exported finds nothing. The showcases were regenerated in `7b4a09cf`; `pnpm ci:local` waits for the visual baselines.
- **13.7** Documentation complete (spec §14), `MIGRATION.md`, the project profile and READMEs.
  **Done** (integration, `5c8b7278`): MIGRATION.md final, with the old Spreadsheet's props and what was removed; the
  data-grid README's guide table; the project profile. `SECURITY.md` came with 13.4 (`f41a6713`).

## Changes after the plan

The tracks were integrated on `task/dg-integ` in this order: preferences, visual, CSV, formulas, decimal, sheet,
format. Each one was reconciled with Phase 1's definitions, which win:

- **Preferences:**
  - one preferences store port, Phase 1's `GridPreferencesStore`;
  - Phase 1's `GridWarnings`, `GridClock` and warning values;
  - `GridIdGenerator`, added to `grid-ports.ts`.

  Saved sorts reuse the contract's sort direction and null order. Duplicate column ids throw through
  `assertUniqueGridColumnIds`.

- **Visual:** no code change was needed. `rules/project-profile.md` keeps both its visual-suites sentence and the UI
  kit paragraph.
- **CSV:** exported from the data grid's entry (`data-grid/index.ts`), not the package root. Every later track
  follows this.
- **Formulas:** exported from the data grid's entry. The engine's `warnings` stay values that a caller passes on to its
  `GridWarnings` port.
- **Decimal:** each folder is exported from the data grid's entry. `formulas/decimal.ts` keeps its functions over
  `GridDecimal`, so the package has one big.js wrapper.
- **Sheet:**
  - one row-selection type: the track's `SelectionScope` is Phase 1's `GridRowSelection`;
  - one write port: `GridTransactionPort` is replaced by Phase 1's `GridCommandPort` and `GridCommandResult`, and
    `GridCommandConflict` gains the server's `cells`;
  - duplicate ids throw through Phase 1's checks;
  - the local `GridCommandApplied` is renamed `GridCommandHandled`.
- **Format:**
  - one time-zone port, Phase 1's `GridTimeZoneSource`. The track's `TimeZonePort` is removed, and
    `resolveDisplayRegion` takes the viewer's zone as a value. The zone sources are `createRuntimeGridTimeZoneSource`
    and `createFixedGridTimeZoneSource`. The query track's browser adapter must reuse the runtime source.
  - one `CurrencyCodeSchema`, the format module's, used by money and by server aggregation;
  - `iso4217CurrencyMinorUnitLookup`, which joins money's lookup port to the ISO 4217 table.

  The renderers are in `components/data-table-cells/` (entry `data-table-cells.tsx`), not `components/data-grid-cells/`.
  That folder fits the package's `./components/*` export pattern with no `package.json` change. It is the right name:
  with no public `DataGrid` (answer 1), the renderers are named for `DataTable`. ADR-0031, the architecture and the spec
  now say `data-table-cells`.

- **Export track, as integrated (2027-01-01).** The track's ports sit beside Phase 1's `grid-ports.ts` and duplicate
  none of them. Its `DuplicateIdError` is gone: duplicate ids throw through Phase 1's checks. Four more changes:
  - one formula-injection guard, `data-grid/security/formula-guard.ts`, for CSV, TSV and XLSX;
  - CSV behind the same `TableExportWriter` and `ImportRecordParser` ports;
  - jsPDF's renderers removed with `overrides` and `:optional`, which pnpm 13 needs in place of
    `ignoredOptionalDependencies`;
  - the jsPDF adapter as its own entry, `@repo/ui-kit-logic/table-pdf`, because Metro could not bundle the root once
    jsPDF was in it. The record is [ADR-0051](../../decisions/ADR-0051-data-grid-import-export.md).
- **Api and query tracks, as integrated (2027-01-01).** The plan's `gridSource(endpoint)` is
  `gridEndpointSource` with `createGridQueryAdapter`. The plan's `urlState({ router })` over a `GridRouter` port is a
  `GridUrlState` port, with an adapter in each app's `src/lib/`. `@repo/query` compiles with `module: preserve` and
  bundler resolution, because `@repo/ui-kit-logic` ships extensionless source. For the same reason the API keeps its
  own CSV writer, whose guard now matches the grid's one guard. The integration also changed three things:
  - `isGridSelectionCurrent` follows the sheet track's `reconcileSelectionScope`: a change of filter or search ends
    picked rows too;
  - a 409 gives a conflict with empty `cells`, Phase 1's shape;
  - the field catalogue throws duplicate ids through Phase 1's check.

  The server translation is [ADR-0052](../../decisions/ADR-0052-data-grid-server-translation.md). The data-source
  contract is ADR-0034's "As built" section.

- **Spreadsheet track, as integrated (2027-01-01).** The workbook's sheet types are `SpreadsheetSheet` and
  `SpreadsheetSheetInput`, because the export track's XLSX model already exports `WorkbookSheet` and
  `WorkbookSheetInput`. The rename was squashed into the commits that made each file. The plan's
  `internal/data-grid/interactions/` became `features/spreadsheet/` adapters with their own row window. Labels are a
  `labels` prop with English defaults, not yet in the `UiKitLabels` packs. The spreadsheet track's three ADR drafts are
  ADR-0046's "As built (spreadsheet track)" section.
- **Analytics track, as integrated (2027-01-01).** Its exact-decimal formatters were merged onto the native track's
  Hermes-safe `applyNegativeStyle`. The server pivot imports the aggregation schemas from `@repo/contracts`. The
  track's three ADR drafts are in "As built (analytics track)" sections of ADR-0031 (analytics over the group tree,
  and Recharts in a lazy panel) and ADR-0040 (the server pivot). The typed feature configuration is in ADR-0032.
- **Table track, as integrated (2027-01-01).**
  - The engine keeps one feature `config` mechanism: the table's and the analytics track's were the same.
  - The provisional selection model became `selectionScopeModel`, an adapter over the sheet track's selection-scope
    functions. `gridMatchKey` was replaced by the query track's `gridQueryKey`.
  - The keyboard reads the spreadsheet's key map. Record targets extend the domain's `GridBulkTarget`.
  - Commands and transactions share `newGridCommandId`, and every feature's option is `newCommandId`.
  - `DataTable` draws the analytics view after its last hook. The analytics body does not yet run inside the table's
    head, slots, selection and virtualiser, which is left for the demo wave.
  - Still to do: migrating the todos and the admin examples (2.5, 2.6, 4.7).
- **Cells2 track, as integrated (2027-01-01).**
  - Its renderers' copy was appended to the four ICU catalogues without conflict.
  - Its `test/server-render.tsx` is now the one server-render helper: the table track's `hydrateFromServer` moved
    into it.
  - The sample datasets name the twenty renderers, and every `planned` hint became its real renderer and variant.
    Reshaping the row values for the new renderers is left to the demos.
- **Bench track, as integrated (2027-01-01).**
  - Its ADR draft is [ADR-0053](../../decisions/ADR-0053-data-grid-performance-measurement.md).
  - The formula engine's quadratic grouping of dirty cells was fixed. A test pinned the behaviour first.
  - PERFORMANCE.md records the new formula numbers and the virtualised `DataTable` mounts in jsdom.
- **Free, demo-b, migrate, a11y and demo-a tracks, as integrated (2027-01-01).**
  - Each track's "regenerate the showcase" commits were dropped. The showcases are regenerated once, after the last
    join.
  - **Free:**
    - the analytics view draws the features' toolbar;
    - a sticky grand total is opaque;
    - 25 and 26 are back on the kit's `maxHeight`.
  - **Demo-b:** its presets are the ones kept. Its heatmap steps gave way to the migrate track's, which keep 4.5:1 in
    all four themes, where demo-b's 35% step did not in nord or graphite.
  - **Migrate:**
    - its `peek` was reconciled with the wiring track's (ADR-0034, "As built (migrate track)");
    - its ResizeObserver guard was dropped for the wiring track's identical one;
    - the admin todos' delete asks its question once (`confirm: "all-matching"`).
  - **A11y:**
    - its filter-editor fix applies through the migrate track's new controls;
    - its forced-colours fills went onto the migrate track's heatmap steps;
    - its batched cards use the wiring track's `swapTable`;
    - two focus rings added meanwhile by other tracks gained `focus-visible:outline-hidden`.
  - **Demo-a:**
    - only `reviewQueuePreset` is new;
    - its scenarios 9, 10, 12 and 13 use demo-b's matrix and scorecard presets, with sorting and the side sheet beside
      them;
    - `recordsPreset` keeps `mobileCards` first, although the order no longer matters.
- **Round 2 (PR #52 review):** every query, group, pivot, facet and export runs on the server in `@repo/grid-engine`
  (ADR-0054, ADR-0056); `DataTable` and `Spreadsheet` take no `data`; the browser's and the phone's client row
  models and query engine are removed. PROGRESS.md's "R2" rows hold the items and their commits.
