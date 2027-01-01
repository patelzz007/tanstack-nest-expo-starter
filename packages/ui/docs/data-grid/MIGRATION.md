# Migrating from the old DataTable and Spreadsheet

How a consumer of the old `DataTable`, `Spreadsheet` and ReUI data grid (`@repo/ui/components/legacy/*`) moves to the
new `DataTable` (`@repo/ui/components/data-table`) and `Spreadsheet` (`@repo/ui/components/spreadsheet`), issue #51,
plan 13.5. Every consumer in this repository has moved; the old code is deleted in plan 13.6. This guide is a draft of
the Phase 13.7 document: its first section, "old prop → new feature", is what the migration of the admin showcase and
the admin todos page found.

## Purpose

The old `DataTable` switched each job on with a prop (`search`, `filters`, `paging`, `rowActions`, `selection`, …).
The new one registers a feature for each job in `features`, and its state is one store with a controlled pair per
slice ([DATA-TABLE.md](DATA-TABLE.md), [FEATURE-REGISTRY.md](FEATURE-REGISTRY.md)). Most props map to one feature;
a few behaviours have no equivalent yet, and those are listed with what an example did instead.

## Old prop → new feature

### The table as a whole

| Old                                                                                         | New                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data`, `columns`, `getRowId`                                                               | The same three props; the columns are `DataTableColumnDef<TRow>[]`, with `meta` `{ label, align, nulls, access, description }`. Keep the array at module scope.                                                                                                                                                                                     |
| `heading={{ title, description, actions }}`                                                 | No prop. Draw the heading around the table; name the table with `aria-label` or `caption`. The showcase's `DataTableFrame` is one way.                                                                                                                                                                                                              |
| `emptyState={{ icon, title, description, action }}`                                         | `emptyMessage`, any node.                                                                                                                                                                                                                                                                                                                           |
| `status` on a local table (`loading`, `refreshing`, `error` with `onRetry`, `skeletonRows`) | A `source` port whose `load` answers, waits until its signal aborts, or fails. The built-in "Try again" loads again; a spinner replaces the skeleton rows. A new port object for the same query does not show "refreshing": only a new query or a retry does.                                                                                       |
| `source={{ mode: "server", totalCount, query, onQueryChange }}`                             | `source`: a `GridQueryPort` (the grid sends a `GridQuery`, the port answers a page), with the slices the server reads controlled by the page when they live in the address. A port that already holds a page gives it through `peek(query)`, so the table renders its rows on the server. `dataSource()` (wiring) will adapt `@repo/query` for you. |
| `source={{ mode: "infinite", hasMore, onLoadMore }}`                                        | `infiniteScroll()` on a server table with cursor pages.                                                                                                                                                                                                                                                                                             |
| `labels` (one bag of every string)                                                          | The table's `labels` (`GridLabels`: empty, loading, error, …) plus each feature's own `labels`; the English defaults are exported as `DEFAULT_<FEATURE>_LABELS`.                                                                                                                                                                                    |
| `preferences={{ key, storage }}`                                                            | No public feature yet: `savedViews()` and preferences come with the wiring track. Until then control the slices and save them after mount.                                                                                                                                                                                                          |
| `className`                                                                                 | Still lands on the `<table>`.                                                                                                                                                                                                                                                                                                                       |
| `mobileCard={(row) => …}` with a custom card                                                | `mobileCards({ breakpoint })`: the card is built from the columns (the first is its title, the rest are name and value pairs, row controls included). There is no custom render, and the switch follows the viewport breakpoint, not the table's width.                                                                                             |

### Finding rows

| Old                                                               | New                                                                                                                                                                                      |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `search={{ keys, debounceMs }}`                                   | `globalSearch({ debounceMs })`. It searches every column; leave a column out with `enableGlobalFilter: false`.                                                                           |
| `filters=[{ kind: "select" \| "multi-select", column, options }]` | `filtering({ columns: { [columnId]: { kind, label, options } } })`. A select's value is a list of one. Option counts come with `faceting()` (wiring).                                    |
| `filters=[{ kind: "date-range", zone }]`                          | `filtering({ columns: { due: { kind: "date-range" } }, timeZone })`: the value is `{ from, to }` in epoch milliseconds, `to` excluded; `timeZone` covers every date filter of the table. |
| `sorting={{ initial, cycle }}`                                    | `sorting({ multi, descFirst, removable })` and `initialState.sorting`. Removing a sort is on by default, so "asc, desc, none" needs no option.                                           |
| `paging={{ pageSize, pageSizeOptions }}`                          | `pagination({ pageSizes })` and `initialState.pagination` (`{ kind: "offset", pageIndex, pageSize }`).                                                                                   |
| A tree's search that kept a match's parents                       | TanStack's `filterFromLeafRows`, set by a small app-side feature (`tableOptions: { filterFromLeafRows: true }`).                                                                         |

### Acting on rows

| Old                                                                                | New                                                                                                                                                                                                                                                                |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `rowActions=[{ key, label, description, icon, tone, onSelect(row), isAvailable }]` | `rowActions({ actions: [{ id, label, icon, destructive, visible, disabled, onSelect }], port, rowLabel })`. `onSelect` gets a TanStack row of any type: look the record up by `row.id`. No `description`; the colour `tone`s are gone, only `destructive` remains. |
| An action returning a promise (spinner, then retry)                                | An action without `onSelect`, sent through `port` (`GridCommandPort<GridRowActionCommand>`): applied, or rejected with a reason and "Try again".                                                                                                                   |
| `inline: true`                                                                     | No inline button: actions live in the row menu and its context menu.                                                                                                                                                                                               |
| `rowMenuLabel`                                                                     | `rowActions({ rowLabel })`.                                                                                                                                                                                                                                        |
| `selection={{ bulkActions, onDelete }}`                                            | `rowSelection()` + `bulkActions({ port, actions })`. Delete is an ordinary action with `destructive: true`. The port gets a command whose target is ticked ids, or every matching row minus the excluded ones, never row objects.                                  |
| `exporting`                                                                        | `exporting()` (wiring).                                                                                                                                                                                                                                            |
| `editing` and `meta.cellEdit` (parse, validate, history)                           | No cell editing in `DataTable`. Edit cells in `Spreadsheet` (`editing()`, `validation()`, `history()`), or edit a row in a `sideSheet()` or `draftRows()` editor.                                                                                                  |
| `rowReorder={{ onReorder({ orderedIds }) }}`                                       | `rowReorder({ onMove })` with a `GridRowMoveCommand` (`rowId`, `beforeRowId`); it adds Move up and Move down, and is off while the table is sorted.                                                                                                                |

### Columns and layout

| Old                                                            | New                                                                                                            |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `columnControls.visibility`                                    | `columnVisibility()`: the Columns menu and "Hide column" in each header menu.                                  |
| `columnControls.pinning`                                       | `columnPinning()`.                                                                                             |
| `columnControls.resizing`                                      | `columnSizing()`: a keyboard resize handle, auto-size, widen, narrow and reset.                                |
| `columnControls.reordering`                                    | `columnOrdering()`: Move left and right, and a Reorder panel.                                                  |
| `columnControls.density`, `layout.density`                     | `density()` and `initialState.density` (`compact`, `default`, `spacious`; the old `comfortable` is `default`). |
| `layout.stickyHeader` + `layout.maxHeight`                     | `maxHeight`: a bounded table always sticks its header.                                                         |
| `layout.striped`, `layout.cellBorders`, `layout.width: "auto"` | No option; style through `className`.                                                                          |
| `meta.headerClassName`, `meta.cellClassName`                   | `meta.align`, and the cell renderers of `components/data-table-cells` for the look of a value.                 |

### Row structure

| Old                                                                         | New                                                                                                                          |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `tree={{ getSubRows, defaultExpanded }}`                                    | `getSubRows` and `expanding()`, with `initialState.expanded: true`.                                                          |
| `detail={{ render }}` (a detail row)                                        | `detailPanel({ render })`.                                                                                                   |
| `detail={{ mode: "panel", title, hideColumnsWhileOpen }}` with ↑/↓ stepping | `sideSheet({ render, title })`: a button at the row's end opens it, Escape closes it. No stepping and no hidden columns yet. |
| `rowPinning`                                                                | `rowPinning()`.                                                                                                              |

### Analytics

| Old                                             | New                                                                                                                                 |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Hand-drawn heat, bar, sparkline and trend cells | The renderers: `heatmap`, `bar`, `sparkline`, `trend`, `status`, `badge`, `check`, `number`, `date` ([RENDERERS.md](RENDERERS.md)). |
| A rule list styling rows in the cell renderer   | `conditionalFormatting({ rules })`. It draws the analytics view, which has no sort buttons yet.                                     |

### Package-level names

| Old                                                                              | New                                                                                                                                                                                               |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FilterSelect`, `FilterMultiSelect`, `FilterDateRange` (`internal/data-table`)   | `DataTableSelectFilter`, `DataTableMultiSelectFilter`, `DataTableDateRangePicker` (`components/data-table/filtering/`); copy in `FilteringLabels` (`selected`, `noOptions`, `all`, `clearDates`). |
| `PaginationLabels`, `DEFAULT_PAGINATION_LABELS` from `@repo/ui/lib/table/labels` | `@repo/ui/lib/labels/pagination-labels`.                                                                                                                                                          |
| `ui-kit-logic` `table/` and `spreadsheet/` modules the native kit uses           | `data-grid/native-table/`, same names from the package root.                                                                                                                                      |
