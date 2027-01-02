# ADR-0048: Virtualisation with TanStack Virtual's core class

- **Status:** Accepted (2027-01-01, at the Phase 0 gate); built in Phase 4, with the old lint exception removed in
  Phase 13
- **Decided by:** Spec (§1, §5.11 and §18: TanStack Virtual). Agent: one renderer for every combination, and the small
  hook over the core `Virtualizer` that `packages/ui/src/internal/table-engine/` already uses; the owner did not choose
  those separately.
- **Related:** [ADR-0030](ADR-0030-data-grid-engine.md), [ADR-0037](ADR-0037-data-grid-react-compiler.md),
  [ADR-0046](ADR-0046-data-grid-spreadsheet-model.md)
- **Source:** [#51](https://github.com/patelzz007/tanstack-nest-expo-starter/issues/51); the
  [architecture](../initiatives/data-grid/DATA-GRID-ARCHITECTURE.md) §8; the
  [audit](../initiatives/data-grid/DATA-GRID-AUDIT.md) §4.11 and §8

## Context

Both web engines have four table variants that cannot be combined: plain, drag-and-drop columns, drag-and-drop rows,
and virtual. Column virtualisation covers the centre columns only, with fixed widths and one header row.

The ReUI copy uses `useVirtualizer`, which returns functions the React Compiler cannot memoise, so it needs a lint
exception (`react/incompatible-library` off for `packages/ui/src/components/data-grid/data-grid-table-virtual.tsx`,
`vite.config.ts:555-563`). The table engine avoids that with its own small hook over TanStack's core `Virtualizer`
(`packages/ui/src/internal/table-engine/table-engine-table-virtual.tsx:9-13`).

## Options

| Option                                                       | For                                 | Against                                          |
| ------------------------------------------------------------ | ----------------------------------- | ------------------------------------------------ |
| Keep the four variants                                       | They work                           | Features cannot be combined; four places to fix  |
| `useVirtualizer` in one renderer                             | The documented API                  | Keeps the lint exception                         |
| **One renderer on the core `Virtualizer`, through our hook** | Features combine; no lint exception | Drag-and-drop inside a virtual window needs care |

## Decision

**One renderer composes pinning, drag-and-drop and two-dimensional virtualisation**, on TanStack Virtual's core
`Virtualizer` through our own small hook.

- Row heights may vary; overscan is an option.
- The sticky header, the footer and the pinned columns stay outside the windowed area.
- Selection and focus work by row and column id across virtual boundaries. The focused cell is scrolled into view and
  restored after the window moves.
- The row being dragged stays mounted.

The lint exception for `data-grid-table-virtual.tsx` goes in Phase 13, with the old code.

## As built (table track, 2027-01-01)

- **One `tbody` per windowed row.** Each windowed row is a row group, measured together with its detail panel.
- **Pinned rows and the head stay put.** Pinned rows are sticky row groups under a sticky `thead`, whose height a CSS
  variable gives.
- **Columns window inside the same table.** A `colgroup` and a fixed layout keep the widths.
- **Server render.** The first rectangle on the server equals the first client render, so hydration matches.
- jsdom has no layout. In a consumer's jsdom test, a windowed table mounts no rows unless the test mocks
  `clientHeight`, as the engine's own tests do.
- The cascader keeps its own copy of the virtualiser driver, because it pins the highlighted row. Merging the two is
  left for Phase 13.

## As built (a11y track, 2027-01-01)

**The `keepMounted` slot.** Under row windowing, a row that scrolls out is unmounted. During a drag, the dragged row
(dnd-kit's active node) and its focus went with it. A feature may now declare
`keepMounted: { rowIds(table), subscribe(table, listener) }` in its slots. The body reads it with
`useSyncExternalStore` and adds those rows to the virtual range (`keptRange` over `defaultRangeExtractor`).
`rowReorder` is the first feature to use it. During a long drag, the kept run can grow to every row between the dragged
row and the window. A feature must clear its set when its interaction ends.

## Consequences

- **Good:** features combine, and the lint exception goes.
- **Good:** selection and keyboard work the same on 100 rows and on 100,000.
- **Bad:** drag-and-drop inside a virtual window is harder to get right, and is tested on its own.

## Look at this again when

- TanStack Virtual's React hook becomes safe for the compiler: the hook of our own could go.
- The benchmarks at 100,000 rows and 500 columns miss their targets.
