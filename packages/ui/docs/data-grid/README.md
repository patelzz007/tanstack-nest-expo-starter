# Data grid guides

The guides for the data grid ecosystem of `@repo/ui` (issue #51): one engine on TanStack Table v9, and two public
components, `DataTable` and `Spreadsheet`. They describe the code that exists. A guide for a capability is written in
the phase that builds it; until then the topic is listed below as planned.

## Purpose

`DataTable` shows and manages records: search, filters, sorting, pages, selection, actions, and the analytics features
(grouping, aggregation, pivot, faceting, renderers and KPI cells). `Spreadsheet` is for work on cells: ranges, the
clipboard, the fill handle, formulas and history. Both stand on one private engine in
`packages/ui/src/internal/data-grid/`. There is no separate `DataGrid` component
([ADR-0031](../../../../docs/decisions/ADR-0031-data-grid-components.md)).

## Scope

- In this package: the engine, the two components, their registration functions and presets, the cell renderers, and
  the web adapters (browser storage, the clipboard, downloads, the import worker).
- In `@repo/ui-kit-logic` (`packages/ui-kit-logic/src/data-grid/`): the framework-free domain and its ports, shared
  with the native kit.
- In `@repo/contracts` (`packages/contracts/src/grid.ts`): the wire schemas of the grid query and page.
- Not here: data fetching (`@repo/query` provides the data-source adapter) and URL state (each app provides the router
  adapter). This package imports neither TanStack Query nor a router
  ([ADR-0034](../../../../docs/decisions/ADR-0034-data-grid-ports.md)).

## Architecture

```text
apps ──► @repo/ui  components/data-table · components/spreadsheet · components/data-table-cells
              │        (thin entries: features, presets, chrome, ARIA model)
              ▼
          internal/data-grid  core · engine · features · rendering · interactions · adapters (web)
              │
              ▼
     @repo/ui-kit-logic  data-grid/  domain (query, filters, selection, transactions, …) + ports
              │
              ▼
     @repo/contracts  GridQuerySchema · GridPageSchema
```

The decisions are recorded in [ADR-0030](../../../../docs/decisions/ADR-0030-data-grid-engine.md) to
[ADR-0050](../../../../docs/decisions/ADR-0050-reui-data-grid-not-vendored.md). The full picture, current and target,
is in [DATA-GRID-ARCHITECTURE.md](../../../../docs/initiatives/data-grid/DATA-GRID-ARCHITECTURE.md).

## Responsibilities

| Part                              | Does                                                                                      | Never does                                                            |
| --------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `DataTable`, `Spreadsheet`        | Compose features, render chrome, pick the ARIA model                                      | Hold a feature's logic                                                |
| Features (registration functions) | Register TanStack features and our own modules, own a state slice, add slots and keys     | Depend on a preset, or on another feature's private state             |
| The engine                        | Resolve features and warn about missing ones, keep one state store, run setup and cleanup | Name a business (customers, invoices, …), fetch data, read the router |
| `@repo/ui-kit-logic` `data-grid/` | The domain model with invariants, pure functions, the ports                               | Import React, the DOM, React Native, `@repo/query` or a router        |

## How to use it

The minimal table needs rows, columns and a stable id for each row. Features are turned on with registration functions,
and presets bundle them (answer 28). Each slice of state can be controlled with a pair of props, as TanStack does, or
all at once with `state` and `onStateChange` (answer 29). [DATA-TABLE.md](DATA-TABLE.md) and
[SPREADSHEET.md](SPREADSHEET.md) show each component in use, [PRESETS.md](PRESETS.md) the presets, and
[MIGRATION.md](MIGRATION.md) how a consumer of the old components moves.

## How not to use it

- Do not import `internal/data-grid/*` from an app; use the component entries.
- Do not treat hidden columns as protection: the API decides what a person may see.
- Do not pass rows whose ids repeat: the grid throws, because duplicates corrupt selection and editing. Everything else
  that is misconfigured warns and keeps rendering ([ADR-0039](../../../../docs/decisions/ADR-0039-data-grid-errors.md)).

## Dependencies

TanStack Table v9 and TanStack Virtual (already in this package), `@repo/ui-kit-logic` and, through it,
`@repo/contracts`. The approved new packages and their reasons are in
[DEPENDENCY-DECISIONS.md](../../../../docs/initiatives/data-grid/DEPENDENCY-DECISIONS.md).

## Examples

The admin showcase (`apps/admin/src/features/showcase`) shows every example: the free ReUI-style ones rebuilt on the new
`DataTable`, and the 30 Advanced and 12 extra scenarios ([PRESETS.md](PRESETS.md), Phase 11).

## Testing requirements

Tests sit in `__tests__/` beside the code (rule 11). Every module is at 100% statements, branches, functions and lines.
Components are tested with Testing Library and axe in jsdom, and rendered on the server with `renderToString`. Pure
logic gets property-based tests where spec §11.4 asks for them.

## Known limitations

Each guide lists its own known limitations; [MIGRATION.md](MIGRATION.md) names the old behaviours with no equivalent
yet. What the plan has not finished is in the
[implementation plan](../../../../docs/initiatives/data-grid/IMPLEMENTATION-PLAN.md)'s status table.

## Red flags and anti-patterns

| Red flag                                          | Do instead                                          |
| ------------------------------------------------- | --------------------------------------------------- |
| A boolean prop per feature (`enableSorting`)      | A registration function in `features`               |
| A copy of a TanStack slice in `useState`          | The engine's one store, or a controlled pair        |
| A business calculation inside a cell renderer     | The consumer computes it; the renderer shows it     |
| `fetch` or TanStack Query inside the kit          | A `GridQueryPort` adapter from `@repo/query`        |
| Dates turned into text before they reach the grid | Epoch milliseconds, shown in the viewer's time zone |

## Guides

| Guide                                                                                                                                                          | Status                                                              |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| [PRESETS.md](PRESETS.md) (the 42 scenarios, their data and checks)                                                                                             | Demodata track: written                                             |
| [PRESETS-AND-VIEWS.md](PRESETS-AND-VIEWS.md) (saved views); persistence in [STATE-MANAGEMENT.md](STATE-MANAGEMENT.md)                                          | Written (preferences track)                                         |
| [EDITING.md](EDITING.md) (cells edited in place: editors, rules, commands, undo)                                                                               | Edit track: written                                                 |
| [DATA-TABLE.md](DATA-TABLE.md) (the component, its props, state and read port)                                                                                 | Table track: written                                                |
| [ARCHITECTURE.md](ARCHITECTURE.md), [FEATURE-REGISTRY.md](FEATURE-REGISTRY.md), [STATE-MANAGEMENT.md](STATE-MANAGEMENT.md), [DATA-SOURCES.md](DATA-SOURCES.md) | Phase 1: written; FEATURE-REGISTRY.md rewritten by the table track  |
| [FILTERING.md](FILTERING.md) (filters, search, sorting, the query in the address bar)                                                                          | Query track: written                                                |
| [FEATURE-COMPATIBILITY.md](FEATURE-COMPATIBILITY.md)                                                                                                           | Table track: written                                                |
| [GROUPING-AND-AGGREGATION.md](GROUPING-AND-AGGREGATION.md), [PIVOTING.md](PIVOTING.md)                                                                         | Written (decimal track, then the analytics track)                   |
| [SPREADSHEET.md](SPREADSHEET.md), [CLIPBOARD.md](CLIPBOARD.md), [TRANSACTIONS.md](TRANSACTIONS.md)                                                             | Sheet and spreadsheet tracks: written (the logic and the component) |
| [FORMULA-ENGINE.md](FORMULA-ENGINE.md)                                                                                                                         | Written (formulas track, then the spreadsheet track)                |
| [CSV.md](CSV.md) (CSV and TSV, the clipboard's TSV)                                                                                                            | CSV track: written                                                  |
| [RENDERERS.md](RENDERERS.md), [FORMATTING.md](FORMATTING.md)                                                                                                   | Format track: written                                               |
| [IMPORT-EXPORT.md](IMPORT-EXPORT.md) (export, import, the worker; CSV through the same ports)                                                                  | Export track: written                                               |
| [NATIVE-COMPATIBILITY.md](NATIVE-COMPATIBILITY.md) (what the phone shares, Hermes' gaps)                                                                       | Native track: written                                               |
| [VIRTUALIZATION.md](VIRTUALIZATION.md)                                                                                                                         | Table track: written                                                |
| [ACCESSIBILITY.md](ACCESSIBILITY.md) (WCAG 2.2 AA, the words in four languages)                                                                                | A11y track: written                                                 |
| [TESTING.md](TESTING.md) (visual regression and the browser axe suite)                                                                                         | Written (visual track)                                              |
| [PERFORMANCE.md](PERFORMANCE.md) (benchmarks, memory, bundle budgets)                                                                                          | Bench track: written                                                |
| [MIGRATION.md](MIGRATION.md) (old prop → new feature, what was removed)                                                                                        | Written (migrate track, final at integration)                       |
| [SECURITY.md](SECURITY.md) (spec §10: each control, its code and its tests)                                                                                    | Written (the plan 13.4 review, at integration)                      |
