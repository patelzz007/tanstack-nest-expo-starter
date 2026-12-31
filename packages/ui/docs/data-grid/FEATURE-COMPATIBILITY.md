# Feature compatibility

Which `DataTable` features need each other, which share state or TanStack parts, which combinations are tested, and
the known limits of combining them (issue #51). Each limit below was checked in the code; the file is named so it can
be checked again when the code changes. How a feature is built is in [FEATURE-REGISTRY.md](FEATURE-REGISTRY.md).

## The rules

- **Only `bulkActions()` requires another feature: `rowSelection()`.** Without it, `bulkActions()` warns
  (`feature-missing-dependency`) and is off; the rest of the table renders.
- **A feature listed twice** warns, and the first is kept.
- **Order matters only for the order of parts**: toolbar items, added columns, header-menu groups and wrappers follow
  the list. For merged values (options, configuration, column defaults, starting state) a later feature wins.

Why so few dependencies: every table has every slice of state, whatever its features
([ADR-0033](../../../../docs/decisions/ADR-0033-data-grid-state.md)). A feature that reads another's slice, such as
`rowReorder()` reading `sorting`, works whether or not that feature is on, so it does not need to require it.

## What features share

### TanStack features registered by more than one

| TanStack feature          | Registered by                                                      | What follows                                                                                                                                                                                                         |
| ------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `columnSizingFeature`     | `columnSizing()`, `columnPinning()`, `virtualization({ columns })` | Any of them gives the table a fixed layout with a `<colgroup>`, each column at its size. Without `columnSizing()` there is no resize handle, and widths are TanStack's default (150 px) unless a column sets `size`. |
| `columnVisibilityFeature` | `columnVisibility()`, `columnPinning()`                            | With `columnPinning()` alone, `initialState.columnVisibility` hides columns, but there is no Columns menu.                                                                                                           |
| `rowExpandingFeature`     | `expanding()`, `detailPanel()`                                     | One `expanded` slice for both. Use one of the two.                                                                                                                                                                   |
| Filtered row model        | `filtering()`, `globalSearch()`                                    | One filtered model; a row must pass the column filters and the search.                                                                                                                                               |

### Slices one feature writes and another reads

| Slice                                                              | Written by                                                                  | Read by                                                                                 |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `pagination`                                                       | `pagination()`, `infiniteScroll()`, and the engine's follow rule            | Both. Use one: both drive the one slice, and they are not tested together.              |
| `expanded`                                                         | `expanding()`, `detailPanel()`                                              | Both                                                                                    |
| `columnOrder`, `columnPinning`, `columnSizing`, `columnVisibility` | Their own features, and `columnLayout()` for all four                       | Each through its own feature; a slice whose feature is off is kept but not shown        |
| `columnPinning`                                                    | `columnPinning()`                                                           | `columnOrdering()` moves a column only within its pinned block                          |
| `sorting`                                                          | `sorting()`                                                                 | `rowReorder()` turns moving off while any column is sorted, and says why in the toolbar |
| `rowSelection`                                                     | `rowSelection()`; the table resets it when the filter or the search changes | `bulkActions()` plans its target from it and clears it after an applied command         |
| `rowPinning`                                                       | `rowPinning()`                                                              | `rowReorder()` leaves pinned rows where they are                                        |

### Behaviour that depends on two features

- **`keyboardNavigation()` with `expanding()`** makes the table a `treegrid`, whose rows carry `aria-level`,
  `aria-posinset` and `aria-setsize` (`data-table.tsx`, `table/data-table-body.tsx`).
- **`pagination()` or `infiniteScroll()` with `sorting()`, `filtering()` or `globalSearch()`**: a new order, filter or
  search opens the first page in the same update (`firstPageAfter` in `use-grid.ts`), so a server table never sends a
  stale page.
- **`rowReorder()` with `expanding()`**: only top-level rows move; child rows keep their place.

## Tested together

The tests that render features in one table:

| Features                                                                                 | Test                                                                               |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `filtering()`, `sorting()`, `pagination()`, local and server                             | `components/data-table/__tests__/integration/filter-sort-page.test.tsx`            |
| `expanding()`, `rowSelection()`, `keyboardNavigation()`                                  | `components/data-table/__tests__/integration/tree-selection-keyboard.test.tsx`     |
| `bulkActions()`, `rowSelection()`                                                        | `components/data-table/actions/__tests__/data-table-bulk-bar.test.tsx`             |
| `rowActions()`, `rowSelection()`                                                         | `components/data-table/actions/__tests__/data-table-row-actions.test.tsx`          |
| `columnSizing()`, `columnPinning()`                                                      | `components/data-table/columns/__tests__/data-table-columns-integration.test.tsx`  |
| `columnGroups()`, `columnPinning()`                                                      | `components/data-table/columns/__tests__/data-table-column-groups.test.tsx`        |
| `columnOrdering()`, `columnVisibility()`                                                 | `components/data-table/toolbar/__tests__/data-table-column-order-panel.test.tsx`   |
| `columnLayout()`, `columnOrdering()`, `columnVisibility()`                               | `components/data-table/toolbar/__tests__/data-table-layout-menu.test.tsx`          |
| `mobileCards()`, `pagination()`, a selection                                             | `components/data-table/cards/__tests__/data-table-cards.test.tsx`                  |
| `rowReorder()`, `sorting()`; `rowReorder()`, `expanding()` and row pinning               | `components/data-table/rows/row-reorder/__tests__/data-table-row-reorder.test.tsx` |
| `sorting()`, `keyboardNavigation()`                                                      | `components/data-table/keyboard/__tests__/data-table-keyboard.test.tsx`            |
| `keyboardNavigation()`, `virtualization()` rows and columns                              | `components/data-table/keyboard/__tests__/data-table-keyboard.test.tsx`            |
| `sorting()`, `virtualization()`; row pinning, column pinning and a row panel in a window | `components/data-table/virtual/__tests__/data-table-virtualization.test.tsx`       |
| `recordsPreset()`, `minimalPreset()`                                                     | `components/data-table/presets/__tests__/data-table-presets.test.tsx`              |

Paths are under `packages/ui/src/`. Some tests stand in for a feature with a small feature that registers the same
TanStack part: the virtualisation tests pin rows and columns with stand-ins for `rowPinning()` and `columnPinning()`,
and use an `afterRow` slot in place of `detailPanel()`; the row-reorder test does the same for row pinning. Every
other pair is untested: it is expected to work, because features meet only through slices and slots, but no test
proves it.

## Known limits

Each was checked in the code named. Paths are under `packages/ui/src/`.

| Limit                                                                                                                                                                                                                                                                                                                              | Where                                                                                                                      | What to do                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| **Cards apply no row slots and no headers.** A card renders each cell's content only: no `rowAttributes`, `wrapRow` or `afterRow`, and no sort buttons, header menus or resize handles.                                                                                                                                            | `components/data-table/cards/data-table-cards.tsx`                                                                         | Keep a row's controls in cells, and filters and search in the toolbar, which stays. |
| **Cards render every row of the page, outside any window.** The cards list is in the document on every screen, hidden by CSS from the breakpoint up.                                                                                                                                                                               | `components/data-table/cards/data-table-cards.tsx`                                                                         | Do not combine `mobileCards()` with `virtualization()` on large data.               |
| **An explicit offset pagination with `infiniteScroll()` is replaced.** The feature starts on the first cursor page, but a consumer's offset `initialState` (or controlled pagination) wins over it; the table then warns, switches to the first cursor page, and the first load can go out by offset before the switch cancels it. | `components/data-table/pagination/data-table-load-more.tsx`                                                                | Leave `pagination` out of `initialState`, or give a cursor pagination.              |
| **Auto-size measures only the rendered rows.** In a windowed table it fits what is mounted; a column the column window has not mounted keeps its width.                                                                                                                                                                            | `internal/data-grid/features/column-sizing/column-auto-size.ts`                                                            | Auto-size after scrolling to the rows that matter, or set `size` on the column.     |
| **Pinning a collapsed group pins only its kept leaf.** The group's other columns stay unpinned when it is expanded again.                                                                                                                                                                                                          | `components/data-table/columns/data-table-column-pinning-items.tsx`, `columns/__tests__/data-table-column-groups.test.tsx` | Expand the group before pinning it.                                                 |
| **`detailPanel()` and `expanding()` share the `expanded` slice.** Opening a tree row would also open its panel.                                                                                                                                                                                                                    | `internal/data-grid/features/detail-panel/detail-panel.tsx`                                                                | Use one of the two.                                                                 |
| **Tree rows carry `data-level`, `data-posinset` and `data-setsize`, not `aria-level` and its kin, outside a treegrid.** Those attributes are invalid on a plain table's rows; the tree cell says the place in words instead.                                                                                                       | `internal/data-grid/features/expanding/expanding.tsx`, `components/data-table/rows/expanding/data-table-tree-cell.tsx`     | Add `keyboardNavigation()` for a treegrid.                                          |
| **Drafts sit above the table, not in its first rows,** and use the consumer's editor, not the table's cells. The engine has no way to add rows to TanStack's data.                                                                                                                                                                 | `internal/data-grid/features/draft-rows/draft-rows.tsx`                                                                    | Give each field of `renderEditor` a label.                                          |
| **Reorder is not optimistic.** A move shows once the consumer's rows change; a refused move leaves the order as it was.                                                                                                                                                                                                            | `internal/data-grid/features/row-reorder/row-reorder.tsx`                                                                  | Update the local array in `onMove`, or let the port's applied answer reload.        |
| **A dragged row is not kept mounted in a window.** Nothing in `rowReorder()` holds the dragged row in the virtual window, which ADR-0048 asks for, and the pair is untested.                                                                                                                                                       | `components/data-table/rows/row-reorder/data-table-row-reorder.tsx`                                                        | Avoid `rowReorder()` with `virtualization()` until it is built and tested.          |
| **Feature callbacks get TanStack's `Row` for any row type.** `enableRow`, `rowLabel`, `canExpand`, `statusOf`, `visible`, `disabled` and `render` are generic over the row type, so `row.original` is not typed as your row.                                                                                                       | `internal/data-grid/features/row-selection/row-selection-config.ts` and the other features' option types                   | Read values with `row.getValue<T>("column")`.                                       |
| **A row-only window does not fix column widths** unless a feature registers column sizing. Columns then size to the mounted rows' content and can shift while scrolling.                                                                                                                                                           | `components/data-table/table/data-table-colgroup.tsx`, `table/data-table-cells.ts`                                         | Add `columnSizing()`, or window the columns too.                                    |
| **The scroll box goes back to the top on a new filter or search, not on a new order or page.**                                                                                                                                                                                                                                     | `components/data-table/data-table.tsx` (`useResetScrollOnChange` on the match key)                                         | Scroll yourself after a sort, through a feature, if the reader needs it.            |
| **A filter beyond the twentieth is dropped from the server query without a warning,** because a filter group holds at most `GRID_FILTER_MAX_CHILDREN` conditions.                                                                                                                                                                  | `internal/data-grid/source/grid-query-of.ts`                                                                               | Keep a server table's filters to twenty conditions.                                 |

## Combinations to avoid

| Combination                                           | Why                                                    |
| ----------------------------------------------------- | ------------------------------------------------------ |
| `detailPanel()` with `expanding()`                    | One `expanded` slice                                   |
| `pagination()` with `infiniteScroll()`                | Both drive `pagination`; untested                      |
| `infiniteScroll()` on local `data`                    | Local rows all show already; it warns and does nothing |
| `mobileCards()` with `virtualization()` on large data | The cards list mounts every row                        |
| `rowReorder()` with `virtualization()`                | A dragged row can unmount; untested                    |
| `bulkActions()` without `rowSelection()`              | It warns and is off                                    |
