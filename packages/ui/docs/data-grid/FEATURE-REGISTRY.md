# Feature registry

How a `DataTable` feature is built, what the engine does with it, and what each built-in feature registers (issue #51,
[ADR-0032](../../../../docs/decisions/ADR-0032-data-grid-feature-registration.md)). The engine is in
`packages/ui/src/internal/data-grid/`: `grid-feature.ts`, `grid-slots.ts`, `use-grid.ts` and `use-grid-state.ts`.

Why features are functions and not boolean props: a feature carries its TanStack parts, its options, its copy and its
rendered parts together, and only the features a table lists are registered with TanStack. A table without sorting
has no sorting code path, and a new capability is a new function rather than a new prop on every table.

## What a feature is

A feature is a `GridFeature` (exported as `DataTableFeature`), usually returned by a function that takes its options:

| Field              | Required | What it is for                                                                                         |
| ------------------ | -------- | ------------------------------------------------------------------------------------------------------ |
| `id`               | yes      | The feature's name. The engine and other features ask for it (`runtime.features.has("rowSelection")`). |
| `requires`         | yes      | The ids of the features it needs; `[]` for none.                                                       |
| `tableFeatures`    | yes      | The TanStack Table features and row models it registers; `{}` for none.                                |
| `tableOptions`     | no       | TanStack options that do not mention the row type, such as `enableMultiSort`.                          |
| `config`           | no       | What it tells the renderer and other parts, under its own key of `GridFeatureConfig`.                  |
| `slots`            | no       | The parts it adds to the rendered table (see [Slots](#slots)).                                         |
| `columnDefaults`   | no       | Defaults for every column, such as sorting's comparator.                                               |
| `transformColumns` | no       | Changes the consumer's columns before TanStack sees them.                                              |
| `initialState`     | no       | Where some slices start, unless the consumer's `initialState` says otherwise.                          |
| `initialStateOf`   | no       | Slices read from outside when the grid starts (the address), over every `initialState`; called once.   |
| `setup`            | no       | Runs after mount and returns its cleanup.                                                              |

### Resolving the list

The list is resolved once, when the table is created (`resolveGridFeatures` in
`packages/ui-kit-logic/src/data-grid/features/grid-features.ts`):

- **A repeated id** warns (`feature-repeated`) and the first entry is kept.
- **A missing dependency** warns (`feature-missing-dependency`) and turns the feature off. Turning one off can strand
  another, so the check repeats until nothing more is turned off.
- **Nothing throws.** A wrong list renders a smaller table instead of no table (answer 30,
  [ADR-0039](../../../../docs/decisions/ADR-0039-data-grid-errors.md)). The only throws in the grid are two rows or
  two columns with one id, and `columnLayout()` given two presets with one id.

What was turned off, and why, is in `runtime.features.disabled()`; `has(id)` and `list()` answer for the active
features. Every warning goes through the `GridWarnings` port once per code and subject, however often the table
renders.

The active features keep the order they were listed in, and that order decides every merge below. Because TanStack's
`features` object must stay the same for a table's life, the parts are built on the first render only, and
`DataTable` remounts when the list of ids changes (`gridFeatureSignature`).

### `GridFeatureConfig` and declaration merging

`GridFeatureConfig` (`grid-types.ts`) lists no features. Each built-in feature module adds its own key:

```ts
declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly sorting?: SortingConfig;
  }
}
```

The engine merges the active features' `config` objects, a later feature over an earlier one, and the renderer and
other parts read `runtime.config.sorting`, `runtime.config.virtualization` and so on. A key is present only when its
feature is on, so `config.keyboardNavigation === undefined` means the table is not a grid. Some features (`detailPanel`,
`sideSheet`, `rowPinning`, `rowReorder`, `draftRows`, `rowCommands`, `rowStatus`) set no key: nothing else reads their
settings, which stay in the feature's closure. `GridColumnMeta` grows the same way: `columnGroups()` adds
`meta.collapsedColumn` and `meta.collapsible`, the column helpers add `meta.readOnly`.

Declaration merging works only inside `@repo/ui`, because the entry does not export the module to merge into. A
feature written in an app keeps its settings in its own closure.

### The TanStack `features` object

`composeGridTableFeatures` starts from the grid's column-meta helper and spreads each active feature's
`tableFeatures` in order. Three registries are merged by name instead of replaced: `filterFns`, `sortFns` and
`aggregationFns`. So `filtering()` and another feature that adds a filter function both keep theirs; a later function
with the same name wins. Registering the same TanStack feature twice is harmless: `columnPinning()`, `columnSizing()`
and a column window all register `columnSizingFeature`.

The table's type has every TanStack API, but a method exists at runtime only when its feature is registered. Parts
check first, with `hasTableFeature(table, "columnPinningFeature")`, `gridVisibleLeafColumns(table)` and
`gridVisibleCells(row)`.

### Options, column defaults, columns and the starting state

- **`tableOptions`** are merged, a later feature over an earlier one. The engine adds the options that depend on the
  row type (`getRowId`, `getSubRows`) and the manual modes of a server table.
- **`columnDefaults`** is a function of the row type, called once per table. The results are merged property by
  property into TanStack's `defaultColumn`, so sorting's `sortFn` and filtering's `filterFn` sit side by side. A
  column's own definition wins over them.
- **`transformColumns(columns, collapsedGroups)`** runs in list order, after the columns marked `meta.access: "hidden"`
  are left out. It reads only the collapsed groups, so the columns are rebuilt when those change and not on every
  render. `columnGroups()` collapses groups this way, and `expanding()` wraps the first leaf column's cell.
- **`initialState`** is merged, a later feature over an earlier one, and the consumer's `initialState` goes over the
  result. `infiniteScroll()` uses it to start on the first cursor page, so its first load is already a cursor page.

### The follow rule

When `pagination()` or `infiniteScroll()` is on and `sorting`, `columnFilters` or `globalFilter` changes while the
table is not on its first page, `useGrid` moves `pagination` to the first page in the same update (`firstPageAfter`).
The state store applies both changes at once, and every callback sees the state with both applied. The pagination
change is reported with the source `"api"`. Why in the same update: a server table builds its next query from the
state, so it asks for the first page straight away instead of sending the old page and cancelling it.

### Setup and the lifecycle

`setup({ events, warnings })` runs after mount, in list order; its cleanup runs on unmount in reverse order. Both are
idempotent, so React's strict mode leaves one setup live. A setup that throws warns (`feature-setup-failed`) and the
others go on. Setup never runs on the server. The event bus emits `feature-setup` and `feature-cleanup` for each
feature. Built-in features use setup only to warn about invalid options.

## Slots

A slot is a generic function: the renderer calls it with its own typed table, so one feature works for every row type.
A slot's `view` is `{ table, runtime }`, the typed TanStack table and the `GridRuntime` (state, `update`, features,
config, data status, selection model, query, labels, `announce` and `reveal`).

| Slot               | Where it renders                                                                                                 | Merge                                                             |
| ------------------ | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `toolbarStart`     | The toolbar's start group, which grows                                                                           | Each feature's node in list order                                 |
| `toolbarEnd`       | The toolbar's end group. The toolbar renders only when a feature has a toolbar part                              | In list order                                                     |
| `aboveTable`       | Between the toolbar (and the error and refresh notices) and the table, such as the bulk-action bar               | In list order                                                     |
| `footer`           | Below the table, such as the pager                                                                               | In list order                                                     |
| `overlay`          | After the footer, outside the table's box, such as a side sheet                                                  | In list order                                                     |
| `leadingColumns`   | Columns before the consumer's, built once per table                                                              | In list order                                                     |
| `trailingColumns`  | Columns after the consumer's, built once per table                                                               | In list order                                                     |
| `headerMark`       | Inside a header cell, after its label and description, and part of the header's name, such as "filtered"         | In list order                                                     |
| `headerEnd`        | Inside a header cell, after its marks, and left out of the header's name, such as a resize handle                | In list order                                                     |
| `headerMenuItems`  | The column's header menu, one group per feature; `null` when a feature has none for that column                  | The menu button shows only when some feature has items            |
| `headerAttributes` | `aria-sort` and classes on a header cell                                                                         | The first `ariaSort` wins; classes join                           |
| `wrapHeaderLabel`  | Around a header's label, such as the sort button                                                                 | The first feature wraps innermost                                 |
| `rowAttributes`    | `data-*` attributes, classes and a style on a body row                                                           | Classes join; a later feature's `data` key and style property win |
| `afterRow`         | Below a row, in one row of its own that spans every column, such as a detail panel                               | Every feature's node in that one row; nothing when all are `null` |
| `wrapRow`          | Around a body row's `<tr>`. The wrapper must render that element itself (Base UI's `render`, or a ref and style) | The first feature wraps innermost                                 |
| `swapTable`        | The table, or something in its place, such as the cards switch                                                   | Inside every `wrapTable`; the first feature swaps innermost       |
| `wrapTable`        | Around the scroll box and its table (and any swap), such as a drag-and-drop or row-actions context               | The first feature wraps innermost                                 |
| `wrapRoot`         | Around everything the table renders: toolbar, notices, the parts above, the table, the footer and the overlay    | The first feature wraps innermost                                 |

`wrapRoot` is for a React context that one feature's parts share across the toolbar, the cells and an overlay. The
live region and the runtime provider stay outside it.

A feature's own per-table state (which side sheet is open, which commands are pending, the drafts) is not a slice: it
lives in a store made with `createGridTableStores`, keyed by the table, so one feature list can serve several tables.

## Built-in features

Every feature takes `labels` for its copy (the English defaults are exported as `DEFAULT_<FEATURE>_LABELS`); the
table leaves them out. "Own store" is per-table state outside the slices. Paths in the last column are under
`packages/ui/src/components/data-table/`.

| Id                   | Function               | TanStack features                                                                                                              | Slices                                                             | Slots and parts used                                                     | Requires       | Key options (default)                                                                                                    | UI parts                                                                               |
| -------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------------ | -------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `sorting`            | `sorting()`            | `rowSortingFeature`, sorted row model, `sortFns` `alphanumeric`, `basic`, `datetime`, `text`                                   | `sorting`                                                          | `headerAttributes`, `wrapHeaderLabel`, `columnDefaults`                  | —              | `multi` (true), `maxColumns` (none), `removable` (true), `descFirst` (TanStack's), `locale` ("en"), `nulls` ("last")     | `sorting/data-table-sort-button`                                                       |
| `filtering`          | `filtering()`          | `columnFilteringFeature`, filtered row model, `filterFns` `includesString`, `arrHas`, `equals`, `inDateRange`, `gridDateRange` | `columnFilters`                                                    | `toolbarStart`, `headerMark`, `columnDefaults`                           | —              | `columns` (none: no controls), `timeZone` (the viewer's; UTC on the server), `debounceMs` (300)                          | `filtering/data-table-filter-bar`, `-filter-indicator`, `-text-filter`, `-date-filter` |
| `globalSearch`       | `globalSearch()`       | `globalFilteringFeature`, filtered row model                                                                                   | `globalFilter`                                                     | `toolbarStart`                                                           | —              | `debounceMs` (300; 0 searches on every key)                                                                              | `toolbar/data-table-search`                                                            |
| `pagination`         | `pagination()`         | `rowPaginationFeature`, paginated row model                                                                                    | `pagination`                                                       | `footer`, `setup` (warns about bad sizes)                                | —              | `pageSizes` ([10, 25, 50, 100])                                                                                          | `pagination/data-table-pager`                                                          |
| `infiniteScroll`     | `infiniteScroll()`     | —                                                                                                                              | `pagination` (cursor); starts on the first cursor page             | `footer`, `initialState`                                                 | —              | `margin` (200 px)                                                                                                        | `pagination/data-table-load-more`                                                      |
| `columnVisibility`   | `columnVisibility()`   | `columnVisibilityFeature`                                                                                                      | `columnVisibility`                                                 | `toolbarEnd`, `headerMenuItems`                                          | —              | `headerMenu` (true)                                                                                                      | `toolbar/data-table-columns-menu`, `column-menu/data-table-hide-column-item`           |
| `columnSizing`       | `columnSizing()`       | `columnSizingFeature`, `columnResizingFeature`                                                                                 | `columnSizing`                                                     | `headerEnd`, `headerMenuItems`, `columnDefaults`, `setup` (warns)        | —              | `defaultWidth` (150), `minWidth` (60), `maxWidth` (1000), `step` (10), `largeStep` (50), `direction` (the nearest `dir`) | `columns/data-table-resize-handle`, `-column-sizing-items`, `-set-width-popover`       |
| `columnPinning`      | `columnPinning()`      | `columnPinningFeature`, `columnSizingFeature`, `columnVisibilityFeature`                                                       | `columnPinning`                                                    | `headerMenuItems`                                                        | —              | —                                                                                                                        | `columns/data-table-column-pinning-items`                                              |
| `columnGroups`       | `columnGroups()`       | —                                                                                                                              | `collapsedColumnGroups`                                            | `headerEnd`, `transformColumns`                                          | —              | per group: `meta.collapsedColumn` (its first leaf), `meta.collapsible` (true)                                            | `columns/data-table-group-toggle`                                                      |
| `columnOrdering`     | `columnOrdering()`     | `columnOrderingFeature`                                                                                                        | `columnOrder` (reads `columnPinning`)                              | `toolbarEnd`, `headerMenuItems`                                          | —              | `headerMenu` (true), `direction` (the nearest `dir`)                                                                     | `toolbar/data-table-column-order-panel`, `column-menu/data-table-move-column-items`    |
| `columnLayout`       | `columnLayout()`       | —                                                                                                                              | `columnVisibility`, `columnOrder`, `columnSizing`, `columnPinning` | `toolbarEnd`                                                             | —              | `presets` (none; two with one id throw). With `columnSizing()`, its menu fits and resets every width                     | `toolbar/data-table-layout-menu`                                                       |
| `rowSelection`       | `rowSelection()`       | `rowSelectionFeature`                                                                                                          | `rowSelection`                                                     | `leadingColumns` (`__select`), `aboveTable` (multiple only), `wrapTable` | —              | `mode` ("multiple"), `enableRow` (every row), `rowLabel` (the row id)                                                    | `selection/data-table-select-checkbox`, `-selection-banner`, `-selection-announcer`    |
| `bulkActions`        | `bulkActions()`        | —                                                                                                                              | reads `rowSelection`; clears it after an applied command           | `aboveTable`                                                             | `rowSelection` | `port` and `actions` (required), `newCommandId` (a UUID)                                                                 | `actions/data-table-bulk-bar`                                                          |
| `rowActions`         | `rowActions()`         | —                                                                                                                              | —                                                                  | `trailingColumns` (`__actions`), `wrapRow`, `wrapTable`                  | —              | `actions` (required), `port` (none: actions need `onSelect`), `rowLabel` (the row id), `newCommandId` (a UUID)           | `actions/data-table-row-actions-menu`, `-row-context-menu`, `-row-actions-provider`    |
| `expanding`          | `expanding()`          | `rowExpandingFeature`, expanded row model                                                                                      | `expanded`                                                         | `toolbarStart`, `rowAttributes`, `transformColumns`                      | —              | `paginateExpandedRows` (TanStack's: true), `rowLabel` (the first data cell's text)                                       | `rows/expanding/data-table-tree-cell`, `-expand-all`                                   |
| `detailPanel`        | `detailPanel()`        | `rowExpandingFeature`                                                                                                          | `expanded`                                                         | `leadingColumns` (`detailPanel`), `afterRow`                             | —              | `render` (required), `canExpand` (every row), `rowLabel`                                                                 | `rows/detail-panel/data-table-detail-panel`                                            |
| `sideSheet`          | `sideSheet()`          | —                                                                                                                              | own store                                                          | `trailingColumns` (`sideSheet`), `overlay`                               | —              | `render` (required), `title` (the row label), `rowLabel`                                                                 | `rows/side-sheet/data-table-row-sheet`                                                 |
| `rowPinning`         | `rowPinning()`         | `rowPinningFeature`                                                                                                            | `rowPinning`                                                       | `trailingColumns` (`rowPinning`)                                         | —              | `keepPinnedRows` (TanStack's: true), `rowLabel`                                                                          | `rows/row-pinning/data-table-row-pin-menu`                                             |
| `rowReorder`         | `rowReorder()`         | —                                                                                                                              | reads `sorting`; own store                                         | `toolbarStart`, `leadingColumns` (`rowReorder`), `wrapRow`, `wrapTable`  | —              | `port` or `onMove`, `newCommandId` (a UUID), `rowLabel`                                                                  | `rows/row-reorder/data-table-row-reorder`                                              |
| `draftRows`          | `draftRows()`          | —                                                                                                                              | own store                                                          | `toolbarEnd`, `aboveTable`                                               | —              | `port`, `createDraft` and `renderEditor` (required), `newCommandId` (a UUID)                                             | `rows/draft-rows/data-table-drafts`                                                    |
| `rowCommands`        | `rowCommands()`        | —                                                                                                                              | own store                                                          | `trailingColumns` (`__rowCommands`), `aboveTable`, `wrapRow`             | —              | `port` (required), `deleteMode` ("soft"), `isDeleted` (no row), `duplicate` (true), `newCommandId` (a UUID), `rowLabel`  | `rows/draft-rows/data-table-row-actions`, `-undo-delete`                               |
| `rowStatus`          | `rowStatus()`          | —                                                                                                                              | —                                                                  | `leadingColumns` (`rowStatus`), `rowAttributes`                          | —              | `statusOf` (required)                                                                                                    | `rows/row-status/data-table-row-status`                                                |
| `density`            | `density()`            | —                                                                                                                              | `density`                                                          | `toolbarEnd`                                                             | —              | —                                                                                                                        | `toolbar/data-table-density-menu`                                                      |
| `mobileCards`        | `mobileCards()`        | —                                                                                                                              | —                                                                  | `swapTable`                                                              | —              | `breakpoint` ("md")                                                                                                      | `cards/data-table-cards`                                                               |
| `keyboardNavigation` | `keyboardNavigation()` | —                                                                                                                              | —                                                                  | `config` only (the renderer navigates), `setup` (warns)                  | —              | `pageRows` (10)                                                                                                          | `keyboard/use-grid-keyboard`                                                           |
| `virtualization`     | `virtualization()`     | `columnSizingFeature`, with a column window only                                                                               | —                                                                  | `config` only (the renderer windows)                                     | —              | `rows` (on; `estimateSize` by density, `overscan` 8), `columns` (off; `overscan` 2), `height` (480), `width` (1024)      | `virtual/use-data-table-windows`, `use-head-height`, `use-window-focus`                |

Notes on the table:

- **Only `bulkActions` requires another feature.** Every other feature works alone, though some read slices that
  others write (see [FEATURE-COMPATIBILITY.md](FEATURE-COMPATIBILITY.md)).
- **The added columns** have fixed ids, listed in brackets: `__select`, `__actions`, `__rowCommands`, `detailPanel`,
  `sideSheet`, `rowPinning`, `rowReorder` and `rowStatus`. They cannot be sorted or hidden, so give no column of your
  own one of these ids. The ids are exported (`ROW_SELECTION_COLUMN_ID` and the like).
- **`keyboardNavigation()` with `expanding()`** makes the table a `treegrid`, and its rows carry `aria-level`,
  `aria-posinset` and `aria-setsize`. Without keyboard navigation the rows carry `data-level`, `data-posinset` and
  `data-setsize` instead, and the tree cell says the place in words.
- **`recordsPreset()`** includes `columnOrdering()`, between `columnVisibility()` and `columnSizing()`.
- **`infiniteScroll()`** also changes how the source loads: `DataTable` appends the next cursor page instead of
  replacing the rows when a feature with this id is listed. If the consumer gives an offset pagination explicitly, it
  warns and switches to the first cursor page.
- **The analytics features** (`grouping()`, `aggregation()`, `totals()`, `conditionalFormatting()`, `pivoting()` and
  `analytics()`) are in [GROUPING-AND-AGGREGATION.md](GROUPING-AND-AGGREGATION.md) and [PIVOTING.md](PIVOTING.md).
  With any of them on, `DataTable` draws the analytics view, whose body comes from the group tree of
  `@repo/ui-kit-logic` ([ADR-0031](../../../../docs/decisions/ADR-0031-data-grid-components.md)).

## Write your own feature

A feature in an app uses only the entry's types. This one says how many rows are selected, in the footer, and marks
each row with its depth for styles. It requires `rowSelection`, so without it the table warns and leaves it off.

```tsx
import type { DataTableFeature } from "@repo/ui/components/data-table";

/** The options of `selectedCount`. */
export interface SelectedCountOptions {
  /** The words for a count; `null` when every matching row is selected and the server does not count. */
  readonly label?: (count: number | null) => string;
}

/** A footer line with the number of selected rows. */
export function selectedCount(options: SelectedCountOptions = {}): DataTableFeature {
  const label =
    options.label ?? ((count: number | null): string => (count === null ? "All selected" : `${String(count)} selected`));
  return {
    id: "selectedCount",
    requires: ["rowSelection"],
    tableFeatures: {},
    slots: {
      footer: (view) => {
        const { selection, state } = view.runtime;
        return <p className="text-xs text-muted-foreground">{label(selection.count(state.rowSelection))}</p>;
      },
      rowAttributes: (row) => ({ data: { depth: String(row.depth) } }),
    },
  };
}
```

What to keep in mind:

- **Pick an id no other feature uses.** A second feature with the same id is dropped as a repeat.
- **Keep its settings in the closure.** `options` and the derived `label` are read by the slots; there is no
  `GridFeatureConfig` key to merge from an app.
- **Change state through `view.runtime.update(slice, value, "user")`**, never by holding a copy of a slice.
- **A component that reads TanStack's table during render** starts with `"use no memo"`, so the React Compiler does not
  cache a read that goes stale ([ADR-0037](../../../../docs/decisions/ADR-0037-data-grid-react-compiler.md)).
- **Slot callbacks get TanStack's `Row` for any row type**, so read values with `row.getValue("status")` or
  `row.original` as unknown data, not as your row type.
