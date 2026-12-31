# ADR-0030: One engine on TanStack Table v9's feature registration

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phase 1
- **Decided by:** Spec (§1, §4 "Important refinement: don't overengineer the registry", §18): one shared engine on
  TanStack Table v9, with TanStack's own features used wherever they exist. Owner, by approving the spec in #51 and
  the Phase 0 gate (Phase 0 answer 1: one table component, so one engine serves `DataTable` and `Spreadsheet`). Agent:
  the typing of the engine's table (the Phase 1 spike) and the remount when the feature list changes; the owner did
  not choose those separately.
- **Related:** [ADR-0031](ADR-0031-data-grid-components.md), [ADR-0032](ADR-0032-data-grid-feature-registration.md),
  [ADR-0033](ADR-0033-data-grid-state.md), [ADR-0048](ADR-0048-data-grid-virtualisation.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [audit](../initiatives/data-grid/DATA-GRID-AUDIT.md), findings 1 and 4; the
  [architecture](../initiatives/data-grid/DATA-GRID-ARCHITECTURE.md) §4.1

## Context

The web kit has two table engines that never import each other. `packages/ui/src/components/data-grid/` (12 files,
10,356 lines) is ReUI's free data-grid, edited. `packages/ui/src/internal/table-engine/` (17 files, 8,828 lines) is a
separate port of the same design from the starter kit. The native kit has a third
(`packages/ui-native/src/internal/data-grid/`).

Each registers one fixed bundle of every TanStack feature: `dataGridFeatures`
(`packages/ui/src/components/data-grid/data-grid.tsx:178`), `tableEngineFeatures`
(`packages/ui/src/internal/table-engine/table-engine.tsx:201-250`) and the native `dataGridFeatures`
(`packages/ui-native/src/lib/data-grid.ts:146`). A feature that a table does not use is registered anyway. The table
type is pinned to that one bundle (`DataGridTableInstance`, `packages/ui/src/components/data-grid/data-grid.tsx:234`).

TanStack Table v9 (9.3.8 in the lockfile) lets each table register only the features it needs. Its table types are
generic in the feature set, so a different set gives a different type.

## Options

| Option                                                                    | For                                                             | Against                                                                                                 |
| ------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Keep the two engines                                                      | No migration                                                    | Every fix twice; the spec's Don'ts 1 and 4                                                              |
| A custom engine with TanStack inside it                                   | Full control                                                    | A second engine on top of TanStack, which the spec forbids                                              |
| **One engine on v9's own feature registration**                           | TanStack's features stay TanStack's; only what it lacks is ours | The table must be typed without casts, whatever list of features a grid has                             |
| Typing: infer the table type from each feature list                       | The type shows exactly the registered features                  | The types are invariant in the feature set; composing them from a list needs casts the strict rules ban |
| **Typing: one broad registry type, `GridTableFeatures`, for every table** | The table type is the same for every list; no casts             | The type shows every feature's API, registered or not                                                   |
| Typing: always register every TanStack feature, gate only ours            | Simple types; the fallback the Phase 0 plan kept                | A disabled TanStack feature still costs its work, which the spec's §6 rule 3 forbids                    |

## Decision

**One engine in `packages/ui/src/internal/data-grid/`, on TanStack Table v9.** TanStack's own features (sorting,
filtering, faceting, pagination, grouping, aggregation, expanding, row selection, column visibility, ordering, sizing,
pinning and row pinning) are used wherever they do the job. Our modules cover only what v9 does not, such as the
filter builder, editing, transactions, formulas, clipboard and export.

- **Each feature descriptor carries the TanStack features it needs**, for example
  `{ rowSortingFeature, sortedRowModel, sortFns }`. The engine builds TanStack's `features` object from the active
  descriptors only, so a disabled feature registers nothing at runtime.
- **The table is typed once.** `GridTableFeatures` is an interface that extends TanStack's `TableFeatures` with a
  required `columnMeta: GridColumnMeta`. The composed object is typed as that broad registry, so
  `useTable<GridTableFeatures, TData>` has the same type for every feature list, with no cast and no invariance
  problem. Registration at runtime is still per list. The Phase 1 spike checked that a reduced composition and
  `columnDef.meta.label` type-check under the strict rules.
- **Code asks the registry before it calls a feature's API**: `grid.features.has("sorting")`. v9's core stubs make
  core rendering work with no optional feature registered.
- **The `features` object stays the same for a table's lifetime**, as TanStack requires. A change in the feature list
  remounts the table, keyed by the signature of the feature ids.
- The engine imports no public component, and no feature imports a preset.

## Consequences

- **Good:** one place to fix a table bug; the two web engines and their duplicates go
  ([audit](../initiatives/data-grid/DATA-GRID-AUDIT.md) §5).
- **Good:** a disabled feature costs nothing at runtime.
- **Good:** one table type for every list, so features and renderers are written once.
- **Bad:** the type promises every feature's API, even one that is not registered. A call that skips the registry check
  type-checks and fails at runtime. Tests run each feature off as well as on.
- **Bad:** changing the feature list remounts the table, so focus and an edit in progress are lost. A screen keeps its
  list fixed.

## Look at this again when

- TanStack Table v10 changes the feature model or its types.
- TanStack can type a table from a list of features without casts: then the broad registry type can go.
- A bug comes from a feature API called without the registry check: add a lint or a typed accessor for it.
