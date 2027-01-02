# Data grid architecture: current and target

Issue #51. Approved at the Phase 0 gate on 2027-01-01, as revised for the owner's answers in [OWNER-ANSWERS-PHASE0.md](OWNER-ANSWERS-PHASE0.md).
It reads with [DATA-GRID-AUDIT.md](DATA-GRID-AUDIT.md) (what exists, with evidence), [DATA-GRID-MIGRATION-PLAN.md](DATA-GRID-MIGRATION-PLAN.md) (the fate of every module)
and [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md) (the phases, tasks and checks). Each decision here is an ADR, from
[ADR-0030](../../decisions/ADR-0030-data-grid-engine.md) to
[ADR-0050](../../decisions/ADR-0050-reui-data-grid-not-vendored.md).

The design is **domain-driven, hexagonal and selectively CQRS**, as the rules routed by `rules/README.md` and
ADR-0019, ADR-0020 and ADR-0027 ask: a framework-free domain, ports it owns, adapters at the edges, and commands kept
apart from queries where that buys something.

## 1. Current architecture

```text
apps/web, apps/admin (todos)            apps/admin showcase                        apps/mobile showcase
  todo-table.tsx ─┐                      examples/data-table (60) ─┐               examples/data-grid (43)
  table-query.ts ─┤ URL ⇄ DataTableQuery examples/spreadsheet (10) ┤               examples/data-table (19)
                  │                      plain-examples.ts:64 ──┐  │                        │
                  ▼                                             │  ▼                        ▼
┌──────────────────────── @repo/ui (web) ───────────────────────┼────────────┐  ┌──── @repo/ui-native ─────┐
│ components/data-table.tsx ──► internal/data-table (dt)         │            │  │ components/data-grid.tsx │
│        │        └───────────► internal/spreadsheet (ss) ◄──┐   │            │  │ data-grid-parts.tsx      │
│        ▼                                                   │   ▼            │  │ data-table.tsx           │
│ internal/table-engine (te) ◄── components/spreadsheet.tsx ─┘  components/   │  │ internal/data-grid       │
│   tableEngineFeatures = tableFeatures({ …all… })              data-grid (dg)│  │ internal/data-table      │
│                                                               dataGridFeatures│ dataGridFeatures (3rd)   │
│ components/filters (builder; used by no table)                ◄─ c-data-grid-1…34 (only consumers)        │
│ lib/table/{export,labels,storage}   upstream/components/data-grid (mirror, synced by upstream-sync)        │
└──────────────────────────────┬─────────────────────────────────────────────┘  └───────────┬──────────────┘
                               ▼                                                            ▼
              @repo/ui-kit-logic: table/ (flat query, prefs, export text, pivot, edit history)
                                  spreadsheet/ (A1, formula parser + evaluator, TSV clipboard)
                                  filters/ (nested tree; no evaluator)   money/ (MYR)   pdf/ (ASCII text PDF)
```

What is wrong with it, in one line each (evidence in the audit):

- Two web engines (dg, te) and a third native one, each with a fixed TanStack feature bundle.
- Three copies of cell selection; two query models; a filter builder connected to nothing.
- Controlled state only for the server query; most state in `useState` next to TanStack's own.
- Four mutually exclusive table variants (plain, DnD columns, DnD rows, virtual).
- No data-source, router, persistence or clipboard port: the consumer wires each by hand, and storage is synchronous.
- Floats for money and aggregation; mislabelled XLSX and PDF; no import.

## 2. Target architecture

### 2.1 One picture

```mermaid
flowchart TB
  subgraph apps["apps (composition roots)"]
    webTodos["web/admin features/todos<br/>screen → application/ (grid query, grid commands)<br/>infrastructure/: router adapter"]
    showcase["admin showcase<br/>34 free examples rebuilt on DataTable<br/>30 ReUI-inspired + 12 extra scenarios<br/>(seeded sample data)"]
    mobile["mobile showcase<br/>native grid and table"]
  end

  subgraph query["@repo/query (every platform)"]
    gridSource["data-source adapter<br/>gridSource(endpoint): GridQueryPort + GridCommandPort"]
  end

  subgraph contracts["@repo/contracts"]
    gridContract["src/grid.ts: GridQuerySchema · GridPageSchema<br/>filter-expression schema (bounded depth)<br/>todos reference endpoint · test-only generated records"]
  end

  subgraph ui["@repo/ui (web only)"]
    entries["components/data-table · components/spreadsheet<br/>(two public entries: component, features, presets, port types)"]
    cells["components/data-table-cells<br/>(renderers)"]
    engine["internal/data-grid<br/>core · engine · features · rendering · interactions"]
    webAdapters["web adapters<br/>localStorage · sessionStorage · navigator.clipboard<br/>download · Web Worker · ExcelJS · jsPDF save · time zone"]
  end

  subgraph native["@repo/ui-native"]
    nativeGrid["existing native grid and table<br/>(shared logic only)"]
  end

  subgraph logic["@repo/ui-kit-logic (browser · node · react-native)"]
    domain["data-grid/ domain: GridQuery · GridSort · GridFilterGroup · GridPage<br/>SelectionScope · GridTransaction · GridCommand · GridResult"]
    ports["data-grid/ports: GridQueryPort · GridCommandPort · GridPreferencesStore<br/>GridClipboard · GridClock · GridTimeZoneSource · GridWarnings"]
    memAdapters["platform-free adapters<br/>array read port · memory store · clocks · warnings"]
  end

  webTodos --> entries
  webTodos --> gridSource
  showcase --> entries
  mobile --> nativeGrid
  entries --> engine
  entries --> cells
  cells --> engine
  engine --> domain
  engine --> ports
  webAdapters -. implements .-> ports
  memAdapters -. implements .-> ports
  nativeGrid --> domain
  gridSource -. implements .-> ports
  gridSource --> gridContract
  domain --> gridContract
```

Dependencies point inward. The domain and its ports know no adapter. Each adapter knows the port it fills.

### 2.2 The rules of the picture

| Rule                                                                                                                                                                                                                                         | Why                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **One engine**: `packages/ui/src/internal/data-grid/` on TanStack Table v9's own feature registration. No second engine on top (spec §4 refinement, Don't 1)                                                                                 | Ends the dg / te duplication. [ADR-0030](../../decisions/ADR-0030-data-grid-engine.md)                                             |
| **Two public components**: `DataTable` (records and analytics) and `Spreadsheet`. **There is no public `DataGrid`.** Grouping, aggregation, pivot, faceting, renderers and KPI cells are features that `DataTable` registers                 | Owner answer 1 in [OWNER-ANSWERS-PHASE0.md](OWNER-ANSWERS-PHASE0.md). [ADR-0031](../../decisions/ADR-0031-data-grid-components.md) |
| "Data grid" stays the name of the ecosystem, of the private engine (`internal/data-grid/`), and of the domain (`ui-kit-logic/src/data-grid/`); the renderers' folder is `components/data-table-cells/`                                       | One word for the shared parts; the components keep their task names                                                                |
| **Features are registration functions**, bundled by presets (Part A answer 28). Each declares what it needs; a missing need **warns in every environment** and the feature turns itself off (answer 30)                                      | Spec §6 rules 1-5, 10. [ADR-0032](../../decisions/ADR-0032-data-grid-feature-registration.md)                                      |
| **State: a pair per slice plus a whole-state pair, over one store** (answer 29)                                                                                                                                                              | Spec §6 rules 5-7, §9. [ADR-0033](../../decisions/ADR-0033-data-grid-state.md)                                                     |
| **A framework-free domain** in `ui-kit-logic/src/data-grid/`: value objects with invariants enforced at construction, pure functions, errors as values                                                                                       | Rules 54 and 60; reused by native (answer 19). [ADR-0034](../../decisions/ADR-0034-data-grid-ports.md)                             |
| **Ports in `ui-kit-logic`, adapters at the edges**. Reads (`GridQueryPort`) and writes (`GridCommandPort`) are separate ports. `packages/ui` never imports `@repo/query`, TanStack Query, a router or TanStack Start (Part A answers 13, 14) | ADR-0003, ADR-0014, ADR-0020; owner answer 3. [ADR-0034](../../decisions/ADR-0034-data-grid-ports.md)                              |
| **Throw only for duplicate row or column ids; warn for everything else**                                                                                                                                                                     | Owner answer 7. [ADR-0039](../../decisions/ADR-0039-data-grid-errors.md)                                                           |
| **Dates are epoch ms, shown in the viewer's own time zone**, with no hydration mismatch                                                                                                                                                      | Owner answer 2. [ADR-0038](../../decisions/ADR-0038-data-grid-dates.md)                                                            |
| **Nested folders**, allowed for low-level components (Part A answer 11); tests in `__tests__/` beside the code (rule 11)                                                                                                                     | [ADR-0049](../../decisions/ADR-0049-nested-component-folders.md)                                                                   |
| The engine never names a business (spec §2); renderers never compute business KPIs (spec §5.9)                                                                                                                                               | Rule 60 §6.4                                                                                                                       |

## 3. Where each piece lives

### 3.1 Packages

| Package                  | Owns                                                                                                                                                                                                                                                                                                                                                                                                                         | Must not                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `@repo/contracts`        | `packages/contracts/src/grid.ts`: `GridQuerySchema`, `GridPageSchema`, the filter-expression wire schema with its depth bound, the sort direction and null-order enums. The todos grid endpoint and the test-only generated-records endpoint (Part A answers 33, 34)                                                                                                                                                         | Know React or the grid's UI                                                  |
| `@repo/ui-kit-logic`     | `src/data-grid/`: the domain (query, filters, sorting, selection, keyboard map, transactions, preferences, aggregation, pivot, formulas, money, dates, CSV, export document models, formatting), the **port interfaces** in `ports/`, and the adapters that need no platform (array read port, memory store, system and fixed clocks, console and memory warnings). Gains a dependency on `@repo/contracts` (owner answer 3) | Import React, the DOM, React Native, `@repo/query` or a router               |
| `@repo/query`            | `gridSource(endpoint)`: one object that fills `GridQueryPort` and `GridCommandPort`, with cancellation through `AbortSignal`, conflicts reported and never resolved (Part A answer 37). Gains a dependency on `@repo/ui-kit-logic` (owner answer 3)                                                                                                                                                                          | Import `@repo/ui`                                                            |
| `@repo/ui`               | The engine (`internal/data-grid/`), the two public entries, the renderers, the web adapters (`localStorage`, `sessionStorage`, `navigator.clipboard`, `Blob` download, the import Web Worker, ExcelJS, the jsPDF save step, the browser time zone). Re-exports the port types from its entries (owner answer 3)                                                                                                              | Import `@repo/query`, TanStack Query, a router, TanStack Start, React Native |
| `@repo/ui-native`        | Its existing grid and table, switched to the shared logic where it helps (filters, export text, preferences, formatting). No spreadsheet (Part A answer 19)                                                                                                                                                                                                                                                                  | Import `@repo/ui` or the DOM                                                 |
| `apps/web`, `apps/admin` | The router adapter (TanStack Router `validateSearch`, ADR-0014) in `features/<f>/infrastructure/`; the data source from `@repo/query` in `features/<f>/application/` (ADR-0027); the `tz` cookie read on the server (§7)                                                                                                                                                                                                     | Import TanStack Query                                                        |
| `apps/mobile`            | An AsyncStorage `GridPreferencesStore` in `src/runtime`                                                                                                                                                                                                                                                                                                                                                                      | —                                                                            |

**Dependency direction** (no cycles, rule 60 §13.2):

```text
@repo/contracts ◄── @repo/ui-kit-logic ◄── @repo/ui
       ▲                    ▲          ◄── @repo/ui-native
       │                    │
       └──── @repo/query ───┘            apps ──► all of the above
```

`@repo/ui-kit-logic` and `@repo/contracts` both run on all three runtimes, so the `repo.runtimes` check
(`packages/quality-gates/src/runtimes.ts:37-86`) passes. The alternative, a copy of the query shape in each package,
duplicated a schema; the owner chose the shared one (owner answer 3).

### 3.2 The spec's §4 tree mapped onto this repository

The spec's tree, changed where this repository's rules or the owner's answers require it. Each change is marked **Δ**,
and its reason follows the tree.

```text
packages/ui/
├── docs/data-grid/                      Δ1 the spec's §14 guides (ADRs are central, Δ2)
└── src/
    ├── components/
    │   ├── data-table/
    │   │   ├── index.ts                 public entry: DataTable, its types, its features, its presets, the port types
    │   │   ├── data-table.tsx
    │   │   ├── data-table-toolbar.tsx · -footer.tsx · -pagination.tsx
    │   │   ├── data-table-empty-state.tsx · -loading.tsx · -error.tsx
    │   │   ├── data-table-mobile-cards.tsx     Δ3 kept from today (mobile-card-view)
    │   │   ├── presets/                 records, analytics, financial, scorecard, matrix, review-queue, inventory, crm
    │   │   └── __tests__/               Δ4
    │   ├── spreadsheet/
    │   │   ├── index.ts                 public entry: Spreadsheet, its types, its features, its presets, the port types
    │   │   ├── spreadsheet.tsx · -toolbar.tsx · -formula-bar.tsx · -status-bar.tsx
    │   │   ├── spreadsheet-sheet-tabs.tsx      Δ5 several sheets (Part A answer 32)
    │   │   ├── presets/                 planning
    │   │   └── __tests__/
    │   ├── data-table-cells/            Δ6 the renderers, for both components
    │   │   ├── index.ts
    │   │   ├── text-cell · number-cell · currency-cell · percentage-cell · progress-cell · sparkline-cell
    │   │   ├── bar-cell · heatmap-cell · trend-cell · badge-cell · status-cell · rating-cell · date-cell
    │   │   ├── avatar-cell · link-cell · action-cell · check-cell · rank-cell · chips-cell · strip-cell  Δ7
    │   │   └── __tests__/
    │   └── legacy/                      Δ8 Phase 1 to Phase 13 only
    │       ├── data-table.tsx · spreadsheet.tsx   today's components, unchanged
    │       └── data-grid/               today's ReUI copy, unchanged
    ├── internal/
    │   └── data-grid/                   private: not in package.json exports
    │       ├── core/          create-grid · grid-options · grid-store · grid-events · grid-lifecycle
    │       │                  feature-warnings · duplicate-ids
    │       ├── engine/        feature-registry (TanStack composition) · row-model · column-model · introspection
    │       ├── features/      sorting · filtering · faceting · pagination · infinite-scroll · grouping
    │       │                  aggregation · pivoting · selection · column-management · row-management
    │       │                  editing · transactions · clipboard · exporting · importing · analytics
    │       │                  virtualization · preferences · density · keyboard
    │       │                  formulas · formatting · sheets · url-state · saved-views          Δ9
    │       ├── adapters/      persistence (localStorage, sessionStorage) · clipboard (navigator)
    │       │                  export (Blob download, ExcelJS, jsPDF save) · import (Web Worker) · time-zone
    │       │                  Δ10 no data-source or router adapter here
    │       ├── rendering/     table-renderer · row-renderer · cell-renderer · header-renderer · footer-renderer
    │       ├── interactions/  pointer-controller · keyboard-controller · selection-controller · focus-controller
    │       └── utils/
    └── lib/
        └── table/            Δ11 deleted in Phase 13 (moved into adapters/ and ui-kit-logic)

packages/ui-kit-logic/src/data-grid/      Δ12 the domain (each folder's owner is in §11)
├── query/ · types/ · features/ · ids/ · events/ · lifecycle/ · state/   Phase 1
├── selection/ · keyboard/ · transactions/               sheet track
├── preferences/                                         prefs track
├── csv/ · formulas/ · aggregation/ · pivot/ · money/ · export/ · format/   the other parallel tracks
├── ports/            Δ13 query · command · preferences-store · clipboard · clock · time-zone · warnings
└── adapters/         Δ13 array read port · system and fixed clocks · console and memory warnings

packages/contracts/src/grid.ts            Δ14 the wire schemas
```

| Δ   | Change                                                                                                                                                                                                                                                              | Why                                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Guides in `packages/ui/docs/data-grid/`                                                                                                                                                                                                                             | Part A answer 12                                                                                                                                          |
| 2   | The spec's `decisions/ADR-001…008` become central **ADR-0030 to ADR-0050** in `docs/decisions/`                                                                                                                                                                     | Part A answer 12; `docs/decisions/README.md` ("one file per decision")                                                                                    |
| 3   | Mobile cards stay in DataTable                                                                                                                                                                                                                                      | Today's `packages/ui/src/internal/data-table/mobile-card-view.tsx` and the web todos rely on it (`apps/web/src/features/todos/components/todo-table.tsx`) |
| 4   | `__tests__/` in every folder                                                                                                                                                                                                                                        | Rule 11, `rules/project-profile.md:95-101`; `pnpm architecture` refuses other places                                                                      |
| 5   | Sheet tabs                                                                                                                                                                                                                                                          | Part A answer 32                                                                                                                                          |
| 6   | **No `components/data-grid/` folder.** The spec's `DataGrid` presets (analytics, financial, scorecard, matrix) are `DataTable` presets                                                                                                                              | Owner answer 1                                                                                                                                            |
| 7   | Four more renderers (`check`, `rank`, `chips`, `strip`)                                                                                                                                                                                                             | Needed by the ReUI scenarios ([PRESETS.md](../../../packages/ui/docs/data-grid/PRESETS.md))                                                               |
| 8   | `components/legacy/` holds today's `data-table.tsx`, `spreadsheet.tsx` and `data-grid/` from Phase 1 to Phase 13, with every import rewritten to `@repo/ui/components/legacy/data-table`, `…/legacy/spreadsheet` and `…/legacy/data-grid/<file>` in the same commit | Owner answer 9. [ADR-0031](../../decisions/ADR-0031-data-grid-components.md)                                                                              |
| 9   | Features `formulas`, `formatting`, `sheets`, `url-state`, `saved-views`, `density`                                                                                                                                                                                  | The spec lists them as capabilities without a folder                                                                                                      |
| 10  | No data-source or router adapter in `packages/ui`                                                                                                                                                                                                                   | Part A answers 13, 14: the adapters live in `@repo/query` and the apps                                                                                    |
| 11  | `lib/table/` deleted                                                                                                                                                                                                                                                | Part A answer 18                                                                                                                                          |
| 12  | The domain, its types, schemas, defaults and constants live in `ui-kit-logic`                                                                                                                                                                                       | Spec §7: grid domain types must be framework-free; `lib/` in `@repo/ui` is web-only                                                                       |
| 13  | Port interfaces and platform-free adapters in `ui-kit-logic`                                                                                                                                                                                                        | Rule 54: the port belongs to the capability's owner; native and `@repo/query` reach it without `@repo/ui` (owner answer 3)                                |
| 14  | The wire schemas in `@repo/contracts`                                                                                                                                                                                                                               | Part A answer 33; owner answer 3                                                                                                                          |

### 3.3 Public exports

Today `"./components/*": "./src/components/*.tsx"` maps a name to a file (`packages/ui/package.json`, `exports`). A
folder entry (`data-table/index.ts`) does not match that pattern. Phase 1 adds **explicit entries**, which take
precedence over the pattern:

```json
"./components/data-table": "./src/components/data-table/index.ts",
"./components/spreadsheet": "./src/components/spreadsheet/index.ts"
```

The renderers' entry, `components/data-table-cells/data-table-cells.tsx`, fits the `./components/*` pattern and needs no
explicit entry.

- **Each component entry exports** the component, its types, its registration functions and its presets, and
  re-exports the port types from `@repo/ui-kit-logic` (owner answer 3). A feature that both components use, such as
  `editing()` or `exporting()`, is exported from both entries. There is **no separate `features` entry**.
- Consumers keep `import { DataTable } from "@repo/ui/components/data-table"`: the path does not change, only what is
  behind it. The legacy components are reached through `@repo/ui/components/legacy/*` until Phase 13.
- Explicit named exports only, no wildcard barrel (rule 60 §13.3).

## 4. The engine

### 4.1 TanStack v9 feature registration, and the typing decision

Today each engine calls `tableFeatures({ …every feature… })` once
(`packages/ui/src/internal/table-engine/table-engine.tsx:201`). In the target, each registration function returns a
typed descriptor. Each descriptor carries the TanStack features it needs, for example
`{ rowSortingFeature, sortedRowModel, sortFns }`. The engine composes the TanStack `features` object from the
**active** descriptors only, so a disabled feature registers nothing at runtime: no TanStack feature, no listener, no
key (spec §6 rule 3).

```ts
// Illustrative shape. The code in internal/data-grid/ is the reference.
interface GridFeature<TId extends string, TOptions> {
  readonly id: TId;
  readonly requires: readonly GridFeatureId[]; // checked; a missing one warns and turns this feature off
  readonly tanstack: GridTanStackFeatures; // the native features this one registers, or none
  readonly options: TOptions; // typed, validated with Zod at registration
  readonly slots: GridSlots; // toolbar items, header menu items, cell decorators, footer
  readonly keys: readonly GridKeyBinding[]; // only this feature's keys (Part A answer 51)
  readonly setup?: (grid: GridHandle) => GridCleanup; // lifecycle: listeners, observers; always cleaned up
}
```

**The typing decision (settled by the Phase 1 spike).** The Phase 0 risk was that v9's table types are invariant in
the feature set (`DataGridTableInstance` is pinned to one bundle,
`packages/ui/src/components/data-grid/data-grid.tsx:234`). The spike settled it:

- The engine's table type is `GridTableFeatures`, an interface that extends TanStack's `TableFeatures` with a required
  `columnMeta: GridColumnMeta`.
- The composed object is typed as that broad registry, so the table type is the same for every feature list. There
  are no casts and no invariance problems. Registration at runtime is still per list.
- Code that calls a feature's API first asks the registry: `grid.features.has("sorting")`.
- v9's core stubs make core rendering work with no optional feature.
- Verified: `useTable<GridTableFeatures, TData>` with a reduced composition, and `columnDef.meta.label`, type-check
  under the strict rules.

The Phase 0 fallback (always register every native feature) is not needed.

- **Native first** (spec §4 refinement): sorting, filtering, faceting, pagination, grouping, aggregation, expanding,
  row selection, visibility, ordering, sizing, pinning and row pinning are thin descriptors over TanStack's features.
- **Custom modules** only where TanStack has nothing: filter builder, quick filters, saved views, URL state, detail
  panel, row actions, bulk actions, editing, validation, transactions and history, cell range selection, clipboard,
  fill, formulas, formatting, conditional formatting, totals, pivot, import, export, virtualisation, density,
  preferences.
- **A stable features object.** TanStack's `features` object must stay the same for a table's lifetime, so a change in
  the feature list remounts the table, keyed by the feature-id signature.

### 4.2 Dependency warnings (Part A answer 30)

```text
features={[bulkActions()]}          →  one warning per grid, through GridWarnings:
                                        { code: "feature-dependency-missing", feature: "bulkActions",
                                          missing: ["rowSelection"] }
                                        default text: "[data-grid] bulkActions needs rowSelection. Add
                                        rowSelection() to features, or use recordsPreset(). bulkActions is off."
```

- The same in development, test and production. No throw.
- Turning a feature off cascades: a feature that needs the one turned off is turned off too, with its own warning.
- A feature listed twice warns, and the first one is kept.
- Tests assert the warning through the `GridWarnings` port (default: a console adapter), so the suite stays quiet.

### 4.3 Presets

A preset returns a feature list; the caller can extend it:

```tsx
<DataTable
  data={rows}
  columns={columns}
  features={[...financialPreset({ currency: "MYR" }), exporting({ formats: ["csv", "xlsx"] })]}
/>
```

The spec's `DataGrid` examples become `DataTable` with analytics features, such as
`features={[...analyticsPreset(), pivoting()]}` (owner answer 1). The generic presets are listed in
[PRESETS.md](../../../packages/ui/docs/data-grid/PRESETS.md). The 30 + 12 scenarios and the 34 rebuilt free examples are showcase examples,
not presets (Part A answer 24, owner answer 4).

### 4.4 Introspection, lifecycle and events

- **Introspection** (CORE-014): `grid.features.has(id)`, `grid.features.list()`, and `grid.features.disabled()`, which
  gives each turned-off feature's id and the reason.
- **Lifecycle** (CORE-010): each feature may have `setup(handle) → cleanup`. It runs after mount, and is cleaned up on
  unmount or when the feature list changes.
- **Events** (CORE-012): a typed event bus with `stateChange`, `featureDisabled`, `mount` and `unmount`. The bus counts
  its listeners, so tests prove that nothing leaks.

## 5. State

### 5.1 Five categories (spec §9)

| Category    | Slices                                                                                         | Owner                                                         |
| ----------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Data        | rows, loading, error, total (known or unknown), stale                                          | The query port; the consumer for local arrays                 |
| Query       | sorting, column filters, global filter, pagination (offset or cursor), grouping                | Grid or consumer (controlled); URL through the router adapter |
| View        | column visibility, order, sizing, pinning, row pinning, density, expanded, pivot configuration | Grid or consumer; persisted by preferences                    |
| Interaction | row selection (a `SelectionScope`), cell selection, focus, editing session                     | Grid or consumer                                              |
| Transaction | drafts, pending commands, history (limit 100, Part A answer 48)                                | Grid; commands through `GridCommandPort`                      |

### 5.2 Controlled and uncontrolled (Part A answer 29)

```tsx
// Per slice, as TanStack does:
<DataTable sorting={sorting} onSortingChange={setSorting} />
// Or the whole state at once:
<DataTable state={gridState} onStateChange={setGridState} />
// Or neither: the grid keeps the state, starting from initialState.
<DataTable initialState={{ sorting: [{ id: "title", desc: false, nulls: "last" }] }} />
```

- Each slice has `x`, `onXChange` and `initialState.x`: sorting, columnFilters, globalFilter, pagination,
  rowSelection, columnVisibility, columnOrder, columnSizing, columnPinning, rowPinning, expanded, grouping, and later
  density, cellSelection, pivot and sheets. `state` and `onStateChange` carry all of them.
- **Precedence:** a slice prop wins over `state`, which wins over the grid's own store.
- **One store.** The engine keeps one store per grid for the uncontrolled slices, and always passes TanStack the
  resolved values, so TanStack never holds a second copy. Today
  `packages/ui/src/internal/data-table/use-table-state.tsx:476-505` keeps a copy in `useState` beside TanStack's; that
  goes.
- Callbacks receive the next value and a typed change event (`{ slice, source }`).
- Reducers live in `ui-kit-logic/src/data-grid/state/` and are pure, so the native kit can use them too.

[ADR-0033](../../decisions/ADR-0033-data-grid-state.md) records this.

### 5.3 Selection model (spec §5.8, Part A answer 56)

```ts
type GridRowSelection =
  | { readonly kind: "explicit"; readonly ids: ReadonlySet<string> }
  | {
      readonly kind: "all-matching";
      readonly queryKey: string;
      readonly excluded: ReadonlySet<string>;
      readonly total: number | null;
    };
```

Phase 1 defines this slice type, the code name of the ubiquitous language's `SelectionScope`; the sheet track (§11)
builds its behaviour. The `queryKey` is a stable hash of the normalised `GridQuery`. Any filter or search change resets
the selection. A bulk action on `all-matching` is a command that carries the query and the excluded ids, never a row
array. The grid first shows a confirmation with the count ("Apply to 20,000 matching todos?"). This fixes audit defect
D1.

## 6. Domain, ports and adapters

### 6.1 The domain

`packages/ui-kit-logic/src/data-grid/` is the domain. It has no React, React DOM, React Native, router, TanStack Query
and no I/O; a lint set refuses the first three (§12).

- **Ubiquitous language:** `GridQuery`, `GridSort`, `GridFilterGroup`, `GridFilterCondition`, `GridPage`,
  `SelectionScope`, `GridTransaction`, `GridCommand`. The code, the docs and the tests use these names.
- **Value objects and entities** enforce their invariants at construction. They are parsed with Zod, so an invalid
  state cannot be represented: a filter group deeper than the bound, a page size of zero, a sort on an unknown
  direction.
- **Pure functions** for normalisation, evaluation, aggregation and the rest.
- **Errors are values:** `GridResult<T, E> = { ok: true; value: T } | { ok: false; error: E }`. The domain does not
  throw; the two thrown errors of §8 are in the engine.

### 6.2 The ports

Port interfaces sit in `ui-kit-logic/src/data-grid/ports/` and are re-exported by `@repo/ui`'s component entries
(owner answer 3).

| Port                                 | Shape                                                                                                                                                                                                           | Adapters                                                                                                                                                                                            |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GridQueryPort<TRow>` (read side)    | `load(query, { signal }) → Promise<GridPage<TRow>>`, where a page has `rows`, `total: number \| null` and `nextCursor`. Optional facets, aggregates and `exportAll` come with their features (Part A answer 38) | An array read port in `ui-kit-logic` (Phase 1); `gridSource(endpoint)` in `@repo/query` (todos first)                                                                                               |
| `GridCommandPort<TRow>` (write side) | `execute(command, { signal }) → Promise<GridCommandResult>`. The result is `applied`, `rejected` or `conflict`; it is never the read model                                                                      | The consumer's application layer, through `gridSource(endpoint)`. Conflicts are **reported**, and the consumer chooses (Part A answer 37). Todos keep last write wins (ADR-0011)                    |
| `GridPreferencesStore`               | Async `get`, `set` and `remove` of versioned preferences                                                                                                                                                        | Memory, localStorage and sessionStorage (prefs track); AsyncStorage (`apps/mobile/src/runtime`); remote after #41 (Part A answer 35). [ADR-0035](../../decisions/ADR-0035-data-grid-preferences.md) |
| `GridClipboard`                      | `readText()`, `writeText(text)`. TSV and plain text only (Part A answer 50)                                                                                                                                     | `navigator.clipboard` (`packages/ui`); a memory clipboard for tests                                                                                                                                 |
| `GridClock`                          | `now(): number` (epoch ms)                                                                                                                                                                                      | A system clock; a fixed clock for tests (Phase 1)                                                                                                                                                   |
| `GridTimeZoneSource`                 | The viewer's IANA zone                                                                                                                                                                                          | A browser adapter in `packages/ui` (`Intl.DateTimeFormat().resolvedOptions().timeZone`); a fixed zone for tests and the server (§7)                                                                 |
| `GridWarnings`                       | `warn(warning: GridWarning)`. A warning is a typed value with a `code`                                                                                                                                          | Console and memory adapters (Phase 1)                                                                                                                                                               |

The **file reader and writer**, the **PDF renderer** and the **XLSX workbook** ports are defined by the export track
(§11), not in Phase 1. The **router** is the app's own adapter for the URL-state feature, in
`features/<f>/infrastructure/` (ADR-0014); `packages/ui` imports no router.

### 6.3 CQRS, selectively

- **Queries** read: a `GridQuery` goes in, a `GridPage` (the read model) comes out, through `GridQueryPort`.
- **Commands** write: an edit, a transaction, a bulk action or an import is an explicit typed object in the
  `GridCommand` union. A command handler runs it through `GridCommandPort` and returns `applied`, `rejected` or
  `conflict`. It never returns the read model; the grid reloads through the query side when it needs fresh rows.
  Phase 1 defines the base types (`GridCommand`, `GridCommandResult`); the sheet track builds the transaction and
  history model on them.
- **History, undo, redo and server compensation** work on commands and transactions. Undoing a change the server has
  already applied sends a compensating command and says so; it never pretends to reverse the server (spec §5.7).
- **Not forced** onto renderers or formatting, which are pure presentation.

[ADR-0034](../../decisions/ADR-0034-data-grid-ports.md) records the ports and the split.

### 6.4 The adapters

| Edge          | Adapters                                                                                                                                         | Where                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| No platform   | array read port, system and fixed clocks, console and memory warnings (Phase 1); memory preferences store (prefs track)                          | `ui-kit-logic/src/data-grid/adapters/` and `…/preferences/` |
| Web           | localStorage, sessionStorage, `navigator.clipboard`, `Blob` download, the import Web Worker, ExcelJS, the jsPDF save step, the browser time zone | `packages/ui/src/internal/data-grid/adapters/`              |
| Server data   | `gridSource(endpoint)`                                                                                                                           | `@repo/query`                                               |
| URL           | the router adapter (`validateSearch`)                                                                                                            | each app's `features/<f>/infrastructure/`                   |
| Phone storage | AsyncStorage store                                                                                                                               | `apps/mobile/src/runtime`                                   |

Third-party libraries sit behind a port or an anti-corruption wrapper, so the domain never sees their types: ExcelJS
behind the XLSX workbook port, jsPDF behind the PDF renderer port, big.js behind a few functions in the money and
aggregation code ([ADR-0040](../../decisions/ADR-0040-data-grid-decimal-and-money.md)).

### 6.5 Preferences and server rendering

Preferences are versioned (`{ version, gridId, viewId?, columns, density, filters, grouping, sorting, pivot }`), with
migrations. An unknown column is dropped with a warning, never a crash (spec §9, owner answer 7). One migration
renames the density `comfortable` to `default` (owner answer 10). Saved views are personal, and fully built and
tested now (Part A answer 36); they connect to real users after #41.

The grid renders from props and controlled state on the server. Preferences load **after** mount and apply in one
update, so the first client render matches the server's (fixes audit defect D3,
`packages/ui/src/internal/data-table/use-table-state.tsx:352-354`). The router adapter gives the URL state on the
server too, so a filtered page renders filtered (ADR-0014).

## 7. Dates and time zones (owner answer 2)

The owner's example: an update at 01:00 on 1 January 2027 in Kuala Lumpur is the afternoon of 31 December 2026 in the
United States. Each viewer sees their own local time. [ADR-0038](../../decisions/ADR-0038-data-grid-dates.md) owns the
rule; the format track owns the formatter (§11).

- **Instants are epoch ms everywhere** in code: data, state, query, URL, contracts and exports. **Date-only values**
  are `LocalDate` (`YYYY-MM-DD`) and never shift.
- **Shown in the viewer's zone.** A date renderer takes `timeZone`; the consumer passes the viewer's zone.
- **Server rendering without a hydration mismatch.** The server cannot know the viewer's zone on a first visit, so:
  1. After mount, the browser writes the zone it resolves (`Intl.DateTimeFormat().resolvedOptions().timeZone`) to a
     `tz` cookie. Each app's server reads the cookie, validates it as an IANA zone through `ui-kit-logic`, and renders
     in that zone. Every later request renders the viewer's time on the server.
  2. A request with no cookie renders in a deterministic fallback zone (UTC), and sends that zone with the page. The
     first client render uses the **same** zone, from the props, so the markup matches.
  3. After mount, `GridTimeZoneSource` reports the runtime zone. If it differs, the grid re-renders its dates in one
     update and writes the cookie. Each date cell is a `<time dateTime="…">` with the ISO instant, so the value stays
     machine-readable.
- `packages/ui` reads no cookie and no router. The app's server passes the zone in; the browser's zone comes through
  the `GridTimeZoneSource` port.
- The rest of the apps keep `PLATFORM_DISPLAY_REGION` (Kuala Lumpur,
  `packages/ui-kit-logic/src/time/display-region.ts:13`) until the owner asks for viewer zones app-wide. That is a
  follow-up, not part of #51.

## 8. Error policy (owner answer 7)

[ADR-0039](../../decisions/ADR-0039-data-grid-errors.md) records it.

| Case                                                     | What happens                                                                                        | Why                                                                                         |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Duplicate row ids                                        | **Throws**                                                                                          | They corrupt selection and editing                                                          |
| Duplicate column ids                                     | **Throws**                                                                                          | The same. Today's check (`packages/ui-kit-logic/src/table/column-ids.ts:91`) keeps throwing |
| A missing feature dependency                             | Warns, turns the feature off (cascading)                                                            | Part A answer 30                                                                            |
| A filter on a column that does not exist (orphan filter) | Warns, the filter is dropped. Today it throws (`packages/ui-kit-logic/src/table/column-ids.ts:115`) | Owner answer 7                                                                              |
| An unknown column in saved preferences                   | Warns, the column is dropped                                                                        | Owner answer 7                                                                              |
| Preferences that cannot be migrated                      | Warns, the defaults apply                                                                           | Owner answer 7                                                                              |
| A feature listed twice                                   | Warns, the first is kept                                                                            | Owner answer 7                                                                              |
| Invalid feature options                                  | Warns, the feature is off                                                                           | Owner answer 7                                                                              |

Every warning goes through `GridWarnings`, in every environment, once per grid and code.

## 9. Spreadsheet subsystem

- **Model:** typed records with A1 addressing (Part A answer 31). A1 references bind to **row ids and column ids**,
  not screen positions, so sorting does not re-bind formulas (fixes audit defect D8). The display A1 address is
  computed from the current order. A matrix mode is added only if a preset needs one.
  [ADR-0046](../../decisions/ADR-0046-data-grid-spreadsheet-model.md).
- **Several sheets** (Part A answer 32): `sheets()` holds one record set per sheet; references may be `Sheet2!A1`.
- **Formulas:** our parser and evaluator, extended (Part A answer 43): a dependency graph with incremental
  recalculation, named ranges, sheet references, bounds on parse depth, reference depth and range size (spec §10), and
  big.js for SUM and AVERAGE. No `eval`, no `Function`.
  [ADR-0047](../../decisions/ADR-0047-data-grid-formula-engine.md).
- **Transactions:** every edit, paste, fill and import is one transaction of cell changes, sent as a command (§6.3).
  History keeps 100, configurable.
- **Keyboard:** Excel-style; Cmd on macOS and Ctrl elsewhere, from one platform check (Part A answer 51). The key map
  is domain code in `ui-kit-logic/src/data-grid/keyboard/`, and `interactions/` applies it. It is documented in a table
  in `packages/ui/docs/data-grid/SPREADSHEET.md`. Fixes audit defect D12.

## 10. Rendering, virtualisation and the React Compiler

- One table renderer composes DnD, pinning and virtualisation instead of four exclusive variants.
- Two-dimensional virtualisation on TanStack Virtual's core `Virtualizer`, through our own small hook (te's pattern,
  `packages/ui/src/internal/table-engine/table-engine-table-virtual.tsx:9-13`), which keeps the
  `react/incompatible-library` lint on. [ADR-0048](../../decisions/ADR-0048-data-grid-virtualisation.md).
- ARIA: `role="table"` for a read-only DataTable; `role="grid"` whenever cells can be focused or selected;
  `aria-rowindex` from the **display** order and `aria-colindex` from the visible order (fixes audit defect D2);
  `aria-rowcount` from the total, or `-1` when it is unknown.
- **The React Compiler opt-out stays** (Part A answer 20): `"use no memo"` on the `rendering/` modules and the
  components that read TanStack's builder methods during render. `ui-kit-logic` and the pure engine modules need no
  directive. [ADR-0037](../../decisions/ADR-0037-data-grid-react-compiler.md).
- In-cell charts are SVG built on `packages/ui/src/components/chart-marks.tsx` (Part A answer 55). Recharts only in
  panels, loaded lazily.
- Lazy chunks per heavy feature (pivot, formulas, import, export, XLSX, PDF), with a size budget per entry and a build
  **warning** past it (Part A answer 47).

## 11. Parallel tracks inside `ui-kit-logic/src/data-grid/`

The domain is built in parallel tracks, each in its own worktree and branch, rebased onto `task/data-grid` by the
coordinator. Each track owns its folders; no two tracks write the same one. Phase 1 defines only the interfaces the
tracks plug into: the selection slice type (`GridRowSelection`), the persistence port (`GridPreferencesStore`), and the
command and result base types (`GridCommand`, `GridCommandResult`). [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md) holds the order and
[PROGRESS.md](PROGRESS.md) the log.

| Track          | Owns in `ui-kit-logic/src/data-grid/`                                                                                                                                                                                                                | Owns in `packages/ui`                                                                          | ADR                                                                                                                                                                                                                                                                                   |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core (Phase 1) | `query/`, `types/` (results, command base types, the selection slice, warnings), `ports/`, `adapters/`, `features/`, `ids/`, `events/`, `lifecycle/`, `state/`; the filter expression and the other wire schemas in `packages/contracts/src/grid.ts` | the engine core, feature registration, introspection, the legacy move, the minimal `DataTable` | [0030](../../decisions/ADR-0030-data-grid-engine.md)–[0034](../../decisions/ADR-0034-data-grid-ports.md), [0036](../../decisions/ADR-0036-data-grid-platforms.md), [0039](../../decisions/ADR-0039-data-grid-errors.md), [0049](../../decisions/ADR-0049-nested-component-folders.md) |
| CSV            | `csv/` (parser and writer; the TSV clipboard parse is one configuration of it)                                                                                                                                                                       | —                                                                                              | [0043](../../decisions/ADR-0043-data-grid-csv.md)                                                                                                                                                                                                                                     |
| Formulas       | `formulas/`                                                                                                                                                                                                                                          | —                                                                                              | [0047](../../decisions/ADR-0047-data-grid-formula-engine.md)                                                                                                                                                                                                                          |
| Decimal        | `aggregation/`, `pivot/`, `money/` (integer minor units, big.js)                                                                                                                                                                                     | —                                                                                              | [0040](../../decisions/ADR-0040-data-grid-decimal-and-money.md)                                                                                                                                                                                                                       |
| Export         | `export/` (the document model for PDF, XLSX and JSON; the import pipeline)                                                                                                                                                                           | the ExcelJS and jsPDF adapters, the download, the import worker                                | [0041](../../decisions/ADR-0041-data-grid-exceljs.md), [0042](../../decisions/ADR-0042-data-grid-jspdf.md)                                                                                                                                                                            |
| Format         | `format/` (the ISO 4217 minor-unit table, dates in the viewer's zone, conditional formatting, KPI values)                                                                                                                                            | the SVG cells in `components/data-table-cells/`                                                | [0038](../../decisions/ADR-0038-data-grid-dates.md), [0040](../../decisions/ADR-0040-data-grid-decimal-and-money.md)                                                                                                                                                                  |
| Sheet          | `selection/` (cell and range selection, the all-matching row scope), `keyboard/` (the Excel-style key map), `transactions/` (the transaction and history command model)                                                                              | —                                                                                              | [0046](../../decisions/ADR-0046-data-grid-spreadsheet-model.md)                                                                                                                                                                                                                       |
| Prefs          | `preferences/` (versioned preferences, migrations, saved views, the memory store)                                                                                                                                                                    | the localStorage and sessionStorage adapters, hydration-safe loading                           | [0035](../../decisions/ADR-0035-data-grid-preferences.md)                                                                                                                                                                                                                             |
| Visual         | —                                                                                                                                                                                                                                                    | the Playwright visual and axe harness, the placement rule, a CI job                            | [0045](../../decisions/ADR-0045-data-grid-visual-regression.md)                                                                                                                                                                                                                       |

The approved packages are on branch `task/data-grid-deps` (commit `087a8dea`): jsPDF, jspdf-autotable and big.js in
`ui-kit-logic`, fast-check (dev) in `ui-kit-logic` and `ui`, and ExcelJS in `ui` ([DEPENDENCY-DECISIONS.md](DEPENDENCY-DECISIONS.md)).

## 12. Cross-platform boundary

| Entry or module                                                                                                 | Browser       | Node (SSR, tests)                                                | React Native                                     |
| --------------------------------------------------------------------------------------------------------------- | ------------- | ---------------------------------------------------------------- | ------------------------------------------------ |
| `@repo/ui-kit-logic` `data-grid/*` (domain, ports, platform-free adapters)                                      | Yes           | Yes                                                              | **Yes**                                          |
| `@repo/contracts` grid schemas                                                                                  | Yes           | Yes                                                              | Yes                                              |
| `@repo/query` `gridSource`                                                                                      | Yes           | Yes                                                              | Yes                                              |
| `@repo/ui/components/data-table`, `…/data-table-cells`                                                          | Yes           | Renders on the server                                            | **No** (web only)                                |
| `@repo/ui/components/spreadsheet`                                                                               | Yes           | Renders on the server                                            | **No** (no native spreadsheet, Part A answer 19) |
| `internal/data-grid/adapters/*` (localStorage, clipboard, download, Web Worker, ExcelJS, jsPDF save, time zone) | **Yes, only** | Never loaded on the server (lazy, on user action or after mount) | No                                               |
| `@repo/ui-native` grid and table                                                                                | No            | Jest                                                             | Yes                                              |

[ADR-0036](../../decisions/ADR-0036-data-grid-platforms.md) records the boundary. **Guardrails to add** (rule 60 §20,
`vite.config.ts`):

1. A `UI_HAS_NO_DATA_ACCESS` set for `packages/ui/src/**` refuses `@repo/query`, `@tanstack/react-query*`,
   `@tanstack/react-router*` and `@tanstack/react-start`. Today nothing stops it (`vite.config.ts:329`).
2. `packages/ui-kit-logic/src/data-grid/**` already refuses Node-only modules (`NEUTRAL_PACKAGE`). It also refuses
   `react`, `react-dom` and `react-native`, so the domain stays framework-free.
3. A test in `packages/quality-gates` bundles the `ui-kit-logic` barrel for React Native's resolution conditions and
   finds no DOM global (spec Phase 12 exit criterion).

## 13. What the native side gets

The native kit keeps its components and their props (Part A answer 19). In Phase 12 it swaps internals for the shared
logic where the behaviour is the same: the filter tree and its evaluator, export text and the CSV writer, preferences
with versioning through an async store, formatting (currency minor units, dates in the viewer's zone), and the
selection reducer. Its own `dataGridFeatures` bundle (`packages/ui-native/src/lib/data-grid.ts:146`) stays;
registration functions are web-only. Its "pdf" export keeps writing HTML until someone asks for PDF (owner answer 6).

## 14. The Phase 0 questions, answered

Every question the Phase 0 draft left open is answered in [OWNER-ANSWERS-PHASE0.md](OWNER-ANSWERS-PHASE0.md). This document follows the answers.

| Owner answer | Decision                                                                                         | Where in this document                                              |
| ------------ | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| 1            | `DataTable` and `Spreadsheet`; no public `DataGrid`                                              | §2.2, §3.2 Δ6, §4.3                                                 |
| 2            | Epoch ms, shown in the viewer's zone, with a `tz` cookie for server rendering                    | §7                                                                  |
| 3            | Wire schemas in `@repo/contracts`; ports in `ui-kit-logic`; port types re-exported by `@repo/ui` | §3.1, §3.3, §6.2                                                    |
| 4            | Every example in the showcase: 34 free ones rebuilt on `DataTable`, plus 30 + 12 scenarios       | §2.1, §4.3                                                          |
| 5            | Only the data-grid part of the upstream mirror goes, in Phase 13                                 | [DATA-GRID-MIGRATION-PLAN.md](DATA-GRID-MIGRATION-PLAN.md) §1.1, §4 |
| 6            | jsPDF in `ui-kit-logic`, loaded on demand; native keeps HTML                                     | §11, §13                                                            |
| 7            | Throw only for duplicate ids                                                                     | §8                                                                  |
| 8            | jsPDF's optional dependencies are never installed                                                | [DEPENDENCY-DECISIONS.md](DEPENDENCY-DECISIONS.md) §2               |
| 9            | Old components move to `components/legacy/` in Phase 1                                           | §3.2 Δ8                                                             |
| 10           | `comfortable` becomes `default`, with a preferences migration                                    | §6.5                                                                |
| 11           | Any ISO 4217 code, with a minor-unit table in `ui-kit-logic`                                     | §11 (format track)                                                  |
| 12           | Phase 0 files committed on the branch; pushed when every phase is done                           | [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md)                    |
