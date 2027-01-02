## When to use

- Lists of records people search, filter, sort, page and act on: orders, merchants, members, invoices
- Admin screens with row actions, bulk actions, and columns people hide, pin, resize or move
- Lists backed by an API, a page at a time or as an endless feed
- Records that hold records (a tree), or rows that open to show more (a detail row, a side sheet or a sub-table)
- Figures read at a glance: totals, groups, a pivot, heatmaps and trends

## When not to use

- A short static list with nothing to search or sort: use [Table](/components/table)
- A grid of cells people edit, select in blocks, copy, paste and fill, like a spreadsheet: use [Spreadsheet](/components/spreadsheet)

## Notes

- Every table needs a `source`, `columns` and `getRowId`, and a name (`aria-label` or `caption`). Each job is a feature in `features`; a job whose feature is not listed is not in the table at all
- Keep `columns` and `features` at module scope: the feature list is read once, and the engine rebuilds its columns when the array changes
- The page owns everything about the domain (columns, filters, actions, wording) and the table only draws it
- Rows are always named by their id, never by their position, so a tick or a focus follows its row through a sort, a filter or a page
- Actions that change data are commands sent to a port, which applies them, refuses them with a reason, or reports a conflict

## Data Table: the kit's one table for records

`DataTable` is the only table a page imports for a list of records. It is built on TanStack Table v9, and each job is a feature registered in `features`: search and filters, sorting, paging and infinite scroll, row and bulk actions, column visibility, pinning, sizing, ordering and groups, tree rows, detail rows and side sheets, pinned rows, draft rows and row status, aggregation, totals, grouping and pivots, density, mobile cards, virtualised rows and columns, and keyboard navigation. It reads local rows or a server source, and shows loading, refreshing, stale, empty and error states.

### What is Data Table?

One component for the list screens of an admin app. You pass the rows, the column definitions and the features you want. It draws the table, the toolbar, the pager and the states, with every string taken from each feature's labels.

### Why use Data Table?

Every list screen needs the same jobs done, and building them per screen drifts in behaviour and look. `DataTable` gives each screen the same keyboard support, the same accessibility and the same wording, and a table carries only the features it lists.

### Data Table features

- **Search and filters.** `globalSearch()` over the columns; `filtering({ columns })` with `select`, `multi-select`, `text` and `date-range` editors.
- **Sorting and paging.** `sorting()` and `pagination({ pageSizes })`, with the starting sort and page in `initialState`; `infiniteScroll()` for an endless feed.
- **Rows from the server.** A `source` port the grid sends each query to (page, sort, filters, search, groups, totals) and that answers a page; there is no `data` prop, so nothing is sorted or filtered in the browser.
- **Row and bulk actions.** `rowActions({ actions })` for the menu on each row; `rowSelection()` and `bulkActions({ port })` for acting on many rows.
- **Columns.** `columnVisibility()`, `columnPinning()`, `columnSizing()`, `columnOrdering()` and `columnGroups()`.
- **Rows.** `expanding()` for tree rows, `detailPanel()`, `sideSheet()`, `rowPinning()`, `rowReorder()`, `draftRows()` and `rowStatus()`.
- **Analytics.** `aggregation()`, `totals()`, `grouping()`, `conditionalFormatting()`, `pivotPreset()` and the cell renderers.
- **Look and scale.** `density()`, `mobileCards()` for phones, `virtualization()` for long or wide tables, and `maxHeight`.

## Integrating with other components

Status cells use [Badge](/components/badge)s or the kit's cell renderers, the row menu is a [Dropdown Menu](/components/dropdown-menu), and a query builder such as [Filters](/components/filters) sits above the table. The dashboard home page shows the Kitchen Sink example above.

## Frequently asked questions

### Data Table or Spreadsheet?

`DataTable` for a list of records with a toolbar, a pager and actions. [Spreadsheet](/components/spreadsheet) for a grid of cells people edit, with range selection, copy and paste, drag to fill, formulas and undo.

### How do I connect it to an API?

Pass a `source`: a read port whose `load(query, { signal })` answers a page for the grid's query (page, page size, sort, filters, search) and never throws. Control the slices the address holds (`sorting`, `pagination`, …) so the URL stays the source of truth. A port that already holds the page gives it through `peek(query)`, so a server-rendered table carries its rows.

### Does it remember people's column choices?

The choices are part of the table's state, so a page can save them through `onStateChange` and pass them back in `initialState` (the Saved preferences example). Saved views arrive with the `savedViews()` feature.

### How do I make a cell editable?

`DataTable` edits no cells. Use [Spreadsheet](/components/spreadsheet) for editing in place, or edit a row in a `sideSheet()` or a `draftRows()` editor and send the change as a command.

### How do I save a change to the server?

Send it as a command through a port (`bulkActions({ port })`, `rowActions({ port })`, `rowReorder({ onMove })`, `draftRows({ port })`). The port answers applied, rejected with a reason, or conflict; the table shows the action busy while it runs and the reason with Try again when it is refused.

### Is it accessible?

It draws a real table, or with `keyboardNavigation()` a grid with one tab stop. Sort buttons announce their sort, checkboxes, menus and handles are named, a bounded table's scroll box is reachable by keyboard, and selection, paging and command results are announced as they change.
