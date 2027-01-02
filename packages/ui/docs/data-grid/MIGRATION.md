# Migrating from the old DataTable and Spreadsheet

How a consumer of the old `DataTable`, `Spreadsheet` and ReUI data grid (`@repo/ui/components/legacy/*`) moves to the
new `DataTable` (`@repo/ui/components/data-table`) and `Spreadsheet` (`@repo/ui/components/spreadsheet`), issue #51.
Every consumer in this repository has moved (plan 13.5), and the old code is deleted (plan 13.6, "What was removed"
below). The tables are what the migration of the admin showcase, the admin todos and the web todos found.

## Purpose

The old `DataTable` switched each job on with a prop (`search`, `filters`, `paging`, `rowActions`, `selection`, …).
The new one registers a feature for each job in `features`, and its state is one store with a controlled pair per
slice ([DATA-TABLE.md](DATA-TABLE.md), [FEATURE-REGISTRY.md](FEATURE-REGISTRY.md)). Most props map to one feature;
a few behaviours have no equivalent yet, and those are listed with what an example did instead.

## Old prop → new feature

### The table as a whole

| Old                                                                                         | New                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `source`, `columns`, `getRowId`                                                             | A read port instead of the rows (the server sorts, filters and pages; there is no `data` prop); the columns are `DataTableColumnDef<TRow>[]`, with `meta` `{ label, align, nulls, access, description }`. Keep the array at module scope.                                                                                                                                                          |
| `heading={{ title, description, actions }}`                                                 | No prop. Draw the heading around the table; name the table with `aria-label` or `caption`. The showcase's `DataTableFrame` is one way.                                                                                                                                                                                                                                                             |
| `emptyState={{ icon, title, description, action }}`                                         | `emptyMessage`, any node.                                                                                                                                                                                                                                                                                                                                                                          |
| `status` on a local table (`loading`, `refreshing`, `error` with `onRetry`, `skeletonRows`) | A `source` port whose `load` answers, waits until its signal aborts, or fails. The built-in "Try again" loads again; a spinner replaces the skeleton rows. A new port object for the same query does not show "refreshing": only a new query or a retry does.                                                                                                                                      |
| `source={{ mode: "server", totalCount, query, onQueryChange }}`                             | `source`: a `GridQueryPort` (the grid sends a `GridQuery`, the port answers a page), with the slices the server reads controlled by the page when they live in the address. A port that already holds a page gives it through `peek(query)`, so the table renders its rows on the server. `@repo/query`'s `createGridQueryAdapter` is that port over the API ([DATA-SOURCES.md](DATA-SOURCES.md)). |
| `source={{ mode: "infinite", hasMore, onLoadMore }}`                                        | `infiniteScroll()` on a server table with cursor pages.                                                                                                                                                                                                                                                                                                                                            |
| `labels` (one bag of every string)                                                          | The table's `labels` (`GridLabels`: empty, loading, error, …) plus each feature's own `labels`; the English defaults are exported as `DEFAULT_<FEATURE>_LABELS`.                                                                                                                                                                                                                                   |
| `preferences={{ key, storage }}`                                                            | `savedViews({ gridId })`: named views of the columns, sorts, filters and density, kept per grid and person in a `GridPreferencesStore` (`localStorage` by default) and applied after mount, so the server render never differs. The stored document is versioned; an old `comfortable` density reads as `default`.                                                                                 |
| `className`                                                                                 | Still lands on the `<table>`.                                                                                                                                                                                                                                                                                                                                                                      |
| `mobileCard={(row) => …}` with a custom card                                                | `mobileCards({ breakpoint })`: the card is built from the columns (the first is its title, the rest are name and value pairs, row controls included). There is no custom render, and the switch follows the viewport breakpoint, not the table's width.                                                                                                                                            |

### Finding rows

| Old                                                               | New                                                                                                                                                                                      |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `search={{ keys, debounceMs }}`                                   | `globalSearch({ debounceMs })`. It searches every column; leave a column out with `enableGlobalFilter: false`.                                                                           |
| `filters=[{ kind: "select" \| "multi-select", column, options }]` | `filtering({ columns: { [columnId]: { kind, label, options } } })`. A select's value is a list of one. Option counts come with `faceting()`.                                             |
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
| `exporting`                                                                        | `exporting({ formats })`: CSV, XLSX, JSON and PDF of the selected rows, the page or every matching row ([IMPORT-EXPORT.md](IMPORT-EXPORT.md)).                                                                                                                     |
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
| A rule list styling rows in the cell renderer   | `conditionalFormatting({ rules })`. It draws the analytics view, whose headers sort with `sorting()`.                               |

### Package-level names

| Old                                                                              | New                                                                                                                                                                                               |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FilterSelect`, `FilterMultiSelect`, `FilterDateRange` (`internal/data-table`)   | `DataTableSelectFilter`, `DataTableMultiSelectFilter`, `DataTableDateRangePicker` (`components/data-table/filtering/`); copy in `FilteringLabels` (`selected`, `noOptions`, `all`, `clearDates`). |
| `PaginationLabels`, `DEFAULT_PAGINATION_LABELS` from `@repo/ui/lib/table/labels` | `@repo/ui/lib/labels/pagination-labels`.                                                                                                                                                          |
| `ui-kit-logic` `table/` and `spreadsheet/` modules the native kit uses           | `data-grid/native-table/`, same names from the package root.                                                                                                                                      |
| The label pack's `dataTable` and `tableEngine` families                          | `dataGrid` (`DataGridLabels`): the core copy and each feature's, in the four languages ([ACCESSIBILITY.md](ACCESSIBILITY.md)). The native kit keeps `TableEngineLabels` from `ui-kit-logic`.      |
| `DataTableQuery`, `DataTableQueryChange`, `createDataTableQuery`                 | `GridQuery` from `@repo/contracts`, sent to a `source` port.                                                                                                                                      |
| `pivotDataTableRows` (`lib/table/pivot.ts`)                                      | `pivoting()` over the domain's exact pivot ([PIVOTING.md](PIVOTING.md)).                                                                                                                          |

## The old Spreadsheet

The old `Spreadsheet` switched each behaviour on with a prop and handed every write to `onCellsChange`. The new one
takes `features` (`spreadsheetPreset()` by default) and sends every applied change out as a transaction
([SPREADSHEET.md](SPREADSHEET.md)).

| Old                                          | New                                                                                                                                                                                                        |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data`, `columns`, `getRowId`                | `source` (a `GridQueryPort`; there is no `data` prop), `columns` and `getRowId`; the columns are `SpreadsheetColumn<TRow>[]` (`id`, `header`, `accessor`, `type`, `format`, `formulas`, `pin`), read once. |
| `onCellsChange`, `onCellEditRequest`         | `onTransaction({ sheetId, kind, transaction, document })`; with a `commandPort` each change is saved, rolled back on a rejection, or shown as a conflict.                                                  |
| `selectionMode="range"`, `onSelectionChange` | `rangeSelection()` and `selection`/`onSelectionChange` (a `GridCellSelection`). Without `rangeSelection()` one cell is selected.                                                                           |
| `onCopy`                                     | `clipboard({ pastePolicy, confirmAbove, clipboard })`: TSV and plain text, with a paste preview.                                                                                                           |
| `fillHandle`                                 | `fillHandle()`, with fill down, up, left and right.                                                                                                                                                        |
| `editing`                                    | `editing()`, and `validation({ validator })` for the consumer's rules; `history()` for undo and redo.                                                                                                      |
| `formulas`, `headers="a1"`                   | `formulas()` and `formulas: true` on a column; the sheet always has A1 addresses.                                                                                                                          |
| `rowStatus`, `cellStatus`                    | Saving, rejected and conflict marks come from the `commandPort`'s answers; validation marks from `validation()`.                                                                                           |
| `draftRow`                                   | No draft row in the sheet; `DataTable`'s `draftRows()` adds records above a table.                                                                                                                         |
| `layout`, `virtualize`                       | `density` and `height`; rows are always virtualised.                                                                                                                                                       |
| `labels` (`TableEngineLabels`)               | `labels` (`SpreadsheetLabels`), and the language pack's `dataGrid` family.                                                                                                                                 |
| `ref` (`SpreadsheetApi`)                     | No imperative handle: control `selection` and `activeSheet`, or the whole `state`.                                                                                                                         |

## From local rows to a source (ADR-0054)

Sorting, filtering and searching always run on the server. A table or a Spreadsheet that took `data` takes a
`source` instead: a `GridQueryPort` over the app's own endpoint (`createGridQueryAdapter` in `@repo/query`), with a
`GridFacetPort` for counts and a `GridCommandPort` for writes. In the showcase, the rows moved from
`apps/admin/src/features/showcase/sample-data` to `apps/api/src/contexts/showcase-datasets/data`, and each example
reads them through `apps/admin/src/features/showcase/application`. A test gives the table a fake API behind `fetch`
and checks the query it sends (TESTING.md).

The client engine of `@repo/ui-kit-logic` is gone (`runGridQuery`, `matchGridRows`, `paginateGridRows`,
`computeGridFacets`, `createArrayGridQueryPort`, `createArrayGridFacetPort`), with its tests and benchmarks: every
showcase table reads the API, and a test reads a fake server over the API's engine. `withoutGridField` and
`compileGridPredicate` stay while the filter builder and the facet adapter use them.

## What was removed

Plan 13.6 deleted the old code once nothing imported it:

- `packages/ui/src/components/legacy/`: the old `DataTable`, `Spreadsheet` and the ReUI data grid;
- `packages/ui/src/internal/table-engine/`, `internal/data-table/` and `internal/spreadsheet/`, the engine behind them;
- `packages/ui/src/lib/table/` and the `table-engine-test-harness`;
- `packages/ui-kit-logic/src/table/` and `src/spreadsheet/`, and their re-exports from the package root;
- the label pack's `dataTable` and `tableEngine` families in the four catalogues;
- the ReUI data grid in the upstream mirror, with its manifest entries and examples
  ([ADR-0050](../../../../docs/decisions/ADR-0050-reui-data-grid-not-vendored.md)).

The native kit's own `internal/data-table` in `packages/ui-native` is a different module and stays, rebuilt on a server
source (next section).

## The native DataTable (`@repo/ui-native`)

Since #51 round 2 the native `DataTable` reads its rows from the server (ADR-0055): the owner's
rule that sorting, filtering, search and paging run on the server holds on the phone too. It has no local engine.

| Old prop                                                              | Now                                                                                                                         |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `data`                                                                | `source: GridQueryPort<TData>` (`@repo/ui-kit-logic`); an app builds it in its application layer over `@repo/query`         |
| `pagination` (`client` or `server` with `totalCount`, `onPageChange`) | `getRowId` (required), `pageSize`, `pageSizeOptions`, and `paging: "pages" \| "infinite"` (cursor pages, a "Load more")     |
| `searchKeys`                                                          | `searchable`: the server searches its searchable fields; `searchDebounceMs` still waits for typing to settle                |
| `sorting`, `onManualSortingChange`                                    | `initialSorting`; each sort is a query (empty values last); `sortCycle` unchanged                                           |
| `manualColumnFilters`, `onManualColumnFilterChange`                   | `filters` (each `key` a server field, equality), `facets` for the counts, and `filter` for a caller's own `GridFilterGroup` |
| `isLoading`, `isRefetching`, `error`, `onRetry`                       | From the source: loading, refreshing (rows dimmed), empty and error (with a retry) are the table's own states               |
| `checkbox.selectAllPages` in the bulk context, a boolean              | `selection`/`onSelectionChange`: a `SelectionScope` (ids, or every matching row with exclusions), reset per query           |
| `onCellEdit` as the only write                                        | `commands: GridCommandPort<GridTransactionCommand>` (one `set-cells` a commit); `onCellEdit` still tells the caller         |
| Exports of the rows held                                              | `serverExport` for every matching row (a file, or the rows to write); ticked rows export locally                            |
| —                                                                     | `onQueryChange`: the query the table sends, for a caller that acts on every matching row                                    |

A bulk action on "every matching row" asks for the count first and receives the rows on screen; to reach the rest, read
them by the query from `onQueryChange`, less the exclusions in `onSelectionChange`. A row reorder is reported through
`onRowReorder` and not kept: the order is the server's. The low-level native `DataGrid` keeps its caller-owned TanStack
table; `useDataGridSource` (`@repo/ui-native/lib/data-grid-source`) gives that table its page, to pass with the manual
flags on. The mobile showcase's examples are the worked migrations.
