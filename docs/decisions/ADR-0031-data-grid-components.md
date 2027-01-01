# ADR-0031: Two public components, DataTable and Spreadsheet; the old ones move to `components/legacy/`

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phases 1 to 13
- **Decided by:** Owner (answer 16: "combine `data-grid` and `data-table` into one"; Phase 0 answer 1: "If data-table
  and data-grid are doing the same thing, why do I need data-grid..?"; Phase 0 answer 9: move the old components to
  `components/legacy/`; answer 18: every consumer moves, no deprecation period, the old code is deleted in Phase 13;
  Phase 0 answer 4: show every example in the showcase). Spec (§2 component responsibilities, §6 examples). Agent: the
  entry names, what each entry exports, and which behaviours of the ReUI copy the engine keeps; the owner did not
  choose those separately.
- **Related:** [ADR-0030](ADR-0030-data-grid-engine.md), [ADR-0032](ADR-0032-data-grid-feature-registration.md),
  [ADR-0034](ADR-0034-data-grid-ports.md), [ADR-0049](ADR-0049-nested-component-folders.md),
  [ADR-0050](ADR-0050-reui-data-grid-not-vendored.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [audit](../initiatives/data-grid/DATA-GRID-AUDIT.md) §9; the
  [owner's Phase 0 answers](../initiatives/data-grid/OWNER-ANSWERS-PHASE0.md)

## Context

The paths below are as they were on `main` at `3a6d0ec2`, before Phase 1 moves them.

`DataTable` (`packages/ui/src/components/data-table.tsx:58-68`) and `Spreadsheet`
(`packages/ui/src/components/spreadsheet.tsx:38-47`) stand on `packages/ui/src/internal/table-engine/` and
`packages/ui/src/internal/spreadsheet/`. `DataGrid` (`packages/ui/src/components/data-grid/`) is ReUI's free data-grid
on its own copy of the engine. Only the 34 showcase examples `packages/ui/src/components/examples/c-data-grid-*.tsx`
use it; no app page does.

The spec asked for three public components: `DataTable` for records, `DataGrid` for analytics and `Spreadsheet`. The
Phase 0 audit proposed three thin shells over one engine. The owner saw no job that `DataGrid` does and `DataTable`
cannot.

## Options

| Option                                                                       | For                                                          | Against                                                                                   |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `DataTable`, `DataGrid` and `Spreadsheet` as thin shells over one engine     | The spec's model                                             | Two names for one job; the docs must say when to choose which                             |
| **`DataTable` (records and analytics) and `Spreadsheet`**                    | One table component to learn; analytics is a set of features | The spec's examples must be rewritten                                                     |
| One component for everything                                                 | Fewest names                                                 | The boolean-prop explosion of spec §6; the spreadsheet's ARIA and keys differ             |
| Old code: **move it to `components/legacy/` first**                          | Frees the names; a mechanical move with no behaviour change  | Every consumer's import changes twice                                                     |
| Old code: build the new components under temporary names (`data-table-next`) | The old imports stay until Phase 13                          | A rename of every new import at the end, and two components with one name's job meanwhile |

## Decision

**Two public components: `DataTable` (records and analytics) and `Spreadsheet`.** There is no public `DataGrid`.
Grouping, aggregation, pivot, faceting, the cell renderers and KPI cells are features that `DataTable` registers. The
spec's `DataGrid` examples become `DataTable` with analytics features, for example
`<DataTable features={[...analyticsPreset(), pivoting()]} />`.

"Data grid" stays the name of the ecosystem and of the private engine (`packages/ui/src/internal/data-grid/`). The
renderers' folder is `packages/ui/src/components/data-table-cells/`, named for the component that uses them: with no
public `DataGrid` (answer 1), a `data-grid-cells` name would point at a component that does not exist.

**Public entries**, each an explicit entry in `packages/ui/package.json` `exports`
([ADR-0049](ADR-0049-nested-component-folders.md)):

| Entry                                  | Folder                                                                            | Exports                                                                                                    |
| -------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `@repo/ui/components/data-table`       | `components/data-table/index.ts`                                                  | The component, its types, its registration functions and presets, the port types from `@repo/ui-kit-logic` |
| `@repo/ui/components/spreadsheet`      | `components/spreadsheet/index.ts`                                                 | The same, for the spreadsheet                                                                              |
| `@repo/ui/components/data-table-cells` | `components/data-table-cells/data-table-cells.tsx` (the `./components/*` pattern) | The cell renderers                                                                                         |

A feature that both components use is exported from both entries. There is no separate `features` entry. The port
types are re-exported so an app imports them from the component it uses (Phase 0 answer 3,
[ADR-0034](ADR-0034-data-grid-ports.md)).

**The old components move first (Phase 1).** `components/data-table.tsx`, `components/spreadsheet.tsx` and
`components/data-grid/` move to `packages/ui/src/components/legacy/`, with no change in behaviour. Their imports become
`@repo/ui/components/legacy/data-table`, `@repo/ui/components/legacy/spreadsheet` and
`@repo/ui/components/legacy/data-grid/<file>`, and every consumer is updated in the same commit. Each consumer moves to
the new components in the phase that brings the features it needs
([migration plan](../initiatives/data-grid/DATA-GRID-MIGRATION-PLAN.md) §3).

**The old code is deleted in Phase 13**: `components/legacy/`, `internal/table-engine/`, `internal/data-table/`,
`internal/spreadsheet/`, `lib/table/` and the superseded files of `packages/ui-kit-logic/src/table/` and
`packages/ui-kit-logic/src/spreadsheet/`. The table engine and the spreadsheet model are the base the new engine is
built from. The ReUI copy gives only the behaviours they lack, which are rebuilt in the engine, not copied:

- RTL handling in the scroll area, resizing and drag-and-drop
  (`packages/ui/src/components/data-grid/data-grid-scroll-area.tsx:136-147`,
  `packages/ui/src/components/data-grid/data-grid-table.tsx:240,1563`,
  `packages/ui/src/components/data-grid/data-grid-table-dnd.tsx:227`);
- row status classes, Enter-advance after an edit (`cellEditEnterAdvance`) and the fill-handle variant
  (`packages/ui/src/components/data-grid/data-grid.tsx:947,954,966-968`);
- the selection bar (`packages/ui/src/components/data-grid/data-grid-cell-selection.tsx:2374`).

**The showcase shows every example** (Phase 0 answer 4): the 34 free `c-data-grid-*` examples rebuilt on the new
`DataTable` with the same function, the 30 ReUI Advanced scenarios, and the 12 extra ones.

## As built (analytics track, 2027-01-01)

- **Analytics are `DataTable` features over the domain's group tree.** Grouping, aggregation, totals, pivoting and
  conditional formatting need exact arithmetic and stable ids, which TanStack's float grouping does not give.
  - When any of these features is active, `DataTable` renders `DataTableAnalyticsView`. Its body comes from
    `@repo/ui-kit-logic` (`groupRows`, `groupDisplayLines`, `pivotRows`).
  - TanStack still provides the filtered and sorted rows, and the cell renderers.
  - The numbers match the server adapter and the exports exactly.
  - `DataTableProps` extends `DataTableAnalyticsProps`. `analyticsPreset()` and `pivotPreset()` bundle the usual
    feature lists.
- **The view owns its body.** The table track's body features (the selection column, grouped virtualisation, row
  actions) still have to be wired into the analytics body. They wait for that track.
- **Charts only in a lazy panel.** `group-chart.tsx` is the only analytics module that imports Recharts. It is loaded
  with `React.lazy` when the panel opens on the client, and the server draws a skeleton. A table with no open chart
  never downloads Recharts, and the chart's numbers are also given as text (spec §5.9).

## As built (table track, 2027-01-01)

- **Roles.** A `DataTable` is a plain `<table>` by default. `keyboardNavigation()` makes it `role="grid"`, with one
  tab stop and roving focus.
  - With tree rows (`expanding()`), it is a `treegrid`, and its rows carry `aria-level`, `aria-posinset` and
    `aria-setsize`.
  - Without keyboard navigation, tree rows carry `data-level`, `data-posinset` and `data-setsize` instead.
- **Keys.** They come from the spreadsheet's key map (`resolveGridKey`, with the `webGridPlatform` port), so the
  table and the sheet agree on every key and on the platform's shortcut modifier.
- **One engine store.** The engine keeps every slice in one store. Features add options, column defaults, columns,
  slots, `wrapRoot`, a starting state and typed `config`. Their filter, sort and aggregation functions are merged by
  name.
  - The analytics track's `GridFeatureConfig` declaration merging and `composeGridFeatureConfig` were the same
    mechanism, so the engine keeps one.
- **Selection.** It goes through `GridSelectionModel`, and `selectionScopeModel` is that model over the sheet track's
  selection-scope functions.
  - A selection made before the grid knows its query carries the unbound key `""`. It is bound at the next
    reconcile, so `initialState`'s picks survive the first render.
- **Warnings.** The once-filter keys a warning on its code, subject and message, so two problems of one subject are
  both reported.
- **Left as they are:**
  - drafts render above the table, not as body rows;
  - reordering is not optimistic;
  - feature callbacks get TanStack's untyped `Row`;
  - copy is English `GridLabels` with a `labels` prop per feature, until the i18n phase;
  - the legacy table code stays until Phase 13.
- **Analytics.** Its view does not yet run inside the table's head, slots, selection and virtualiser. That join is
  left for the demo wave.

## As built (a11y track, 2027-01-01)

The accessibility pass (plan 12.3) made three decisions about the components.

**Detail rows are rows.** An open detail panel is a `<tr>` in the grid. It had no `aria-rowindex`, so every index after
it was off by one. Marking it `role="none"` fails axe (`aria-required-children`). So the panel's row now has its own
index, the rows after it shift by the panels open above them, and `aria-rowcount` adds the panels shown. A panel open on
another page is not counted.

**The page's direction is an external store.** Reading `dir` in a layout effect that sets state looped ("Maximum update
depth") and broke the lint rules. Reading it during render missed the first render, when the ref is still `null`.
`useIsRtl(ref)` is a `useSyncExternalStore` over a `MutationObserver` on `dir` attributes. React checks the snapshot
again after commit, so the first mount reads the right direction. Every grid part that needs the direction uses this
one hook, and the direction never comes from a language pack.

**The DataTable's row states go through its one polite region.** The loading, refreshing and error messages had
`status` and `alert` roles of their own beside the table's polite region. A load could be read twice, and an error
interrupted. The visible messages now carry no live role; `data-slot` names them. `dataStateMessage` with
`useDataStateAnnouncement` says a first load, a failed load and an empty load once each, and takes the message back
once it no longer holds. A refresh stays quiet: the table is `aria-busy` and the note shows. A failed command keeps its
`role="alert"` beside its control. A search or filter that matches nothing is left to the search and the filters, which
already say the count.

## As built (integration, 2027-01-01): the old components deleted

Plan 13.6 ended the time in `components/legacy/`. `6067a97e` deleted the old `DataTable`, `Spreadsheet` and ReUI grid,
the table engine, `lib/table/` and `ui-kit-logic`'s `table/` and `spreadsheet/`. `50a5ea91` removed the `dataTable`
and `tableEngine` label families. `73882a3b` made the analytics view come with the analytics features' configuration,
so a records `DataTable` no longer carries it ([PERFORMANCE.md](../../packages/ui/docs/data-grid/PERFORMANCE.md)).

## Consequences

- **Good:** one table component and one spreadsheet; the names say what they are for.
- **Good:** one engine and one codebase, as answer 16 asked.
- **Good:** the moved code keeps working, under test, until each consumer has moved.
- **Bad:** for most of the work, the old and new components live side by side, and the old imports change twice.
- **Bad:** the spec's `DataGrid` examples and wording must be read as `DataTable` with analytics features.

## Look at this again when

- `DataTable` needs defaults for analytics that clash with its defaults for records: a preset should carry them, not a
  second component.
- Anything still imports `components/legacy/` when Phase 13 starts: it stops the deletion.
