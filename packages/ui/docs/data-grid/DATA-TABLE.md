# DataTable

`DataTable` shows and manages records: a table of rows, each with a stable id, and the features a consumer turns on
for it (issue #51). It is one of the two public data-grid components; `Spreadsheet` is the other
([ADR-0031](../../../../docs/decisions/ADR-0031-data-grid-components.md)). Both stand on the private engine in
`packages/ui/src/internal/data-grid/` ([ADR-0030](../../../../docs/decisions/ADR-0030-data-grid-engine.md)).

Import everything from the entry, `@repo/ui/components/data-table`: the component, every feature function with its
options and English copy, the presets, and the port and command types a consumer implements.

## Minimal usage

A table needs rows, columns and a stable id for each row.

```tsx
import type { GridQueryPort } from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumnDef } from "@repo/ui/components/data-table";
import type * as React from "react";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly email: string;
}

// At module scope: the engine rebuilds its columns whenever this array changes.
const columns: readonly DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "email", header: "Email" },
];

// `people` is the read port the app's application layer builds over @repo/query: the server sorts, filters and pages.
export function PeopleTable({ people }: { readonly people: GridQueryPort<Person> }): React.JSX.Element {
  return <DataTable source={people} columns={columns} getRowId={(person) => person.id} aria-label="People" />;
}
```

With no `features` it is a plain, accessible `<table>`: one header row per header group and one row per record. Columns
are TanStack Table v9 column definitions with the grid's `meta` (`label`, `align`, `nulls`, `access`, `description`).

Why `getRowId` is required: rows are addressed by id, never by position, so selection, edits and focus follow the row
after a sort or a new page. Two rows with one id throw, and so do two columns with one id. These are the only
misconfigurations that throw ([ADR-0039](../../../../docs/decisions/ADR-0039-data-grid-errors.md)); everything else
warns and keeps rendering.

The other props:

| Prop                      | What it does                                                                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `caption` or `aria-label` | Names the table. Give one. `caption` is visible, below the table.                                                                                          |
| `getSubRows`              | A row's children, for tree rows (with `expanding()`).                                                                                                      |
| `emptyMessage`            | What the body says when there are no rows; `labels.empty` ("No rows") by default.                                                                          |
| `maxHeight`               | Bounds the scroll box, and the header then sticks to its top (in the analytics view the grand total sticks to its bottom too). Without it the table grows. |
| `hasBorder`               | A line between every column, in the header and the body, and in the grouped and pivot views; `false` by default. See [Column borders](#column-borders).    |
| `labels`                  | The core copy, for another language (see [Labels](#labels-for-other-languages)).                                                                           |
| `warnings`                | Where configuration warnings go; the console by default, in every environment, once per warning.                                                           |
| `selectionModel`          | The selection-scope rules; the default follows Phase 0 answer 56.                                                                                          |
| `className`               | Classes on the `<table>`.                                                                                                                                  |

## Features and presets

Each capability is a feature: a registration function passed in `features`. Only the listed features are registered
with TanStack Table, so a table without sorting carries no sorting code path
([ADR-0032](../../../../docs/decisions/ADR-0032-data-grid-feature-registration.md)).

```tsx
<DataTable
  source={people}
  columns={columns}
  getRowId={(person) => person.id}
  aria-label="People"
  features={[globalSearch(), sorting(), pagination({ pageSizes: [25, 50] })]}
/>
```

The order of the list is the order of the features' parts: their toolbar items, their added columns and their
wrappers. A feature listed twice warns, and the first is kept. A feature whose dependency is missing warns and is
turned off, and so is any feature that needed it. Nothing in the list throws, so a wrong list renders a smaller table,
not no table.

**The list is read once.** The engine builds the TanStack `features` object, the slots and the configuration on the
first render, because TanStack's `features` object must stay the same for a table's life. `DataTable` remounts when the
list of feature ids changes. Changing a feature's options while the ids stay the same does nothing; see
[How not to use it](#how-not-to-use-it).

### Presets

A preset is a feature list for a common job ([PRESETS.md](PRESETS.md) lists the planned ones). It is only a list, so it
spreads: `features={[...recordsPreset(), rowPinning()]}`.

`minimalPreset(options)` is a table to read:

| Option       | Default | Takes                                   |
| ------------ | ------- | --------------------------------------- |
| `sorting`    | on      | `SortingOptions`, or `false` to drop    |
| `pagination` | on      | `PaginationOptions`, or `false` to drop |

`recordsPreset(options)` is a records table. Its features, in this order (the cards may go anywhere in a list of your
own: they are drawn inside every feature's table wrapper, so the row menus and the selection reach them):

| Option               | Default | Takes                                                                                                  |
| -------------------- | ------- | ------------------------------------------------------------------------------------------------------ |
| `mobileCards`        | on      | Its options, or `false`                                                                                |
| `globalSearch`       | on      | Its options, or `false`                                                                                |
| `filtering`          | off     | Its options; on when given, because they name the columns                                              |
| `sorting`            | on      | Its options, or `false`                                                                                |
| `pagination`         | on      | Its options, or `false`                                                                                |
| `columnVisibility`   | on      | Its options, or `false`                                                                                |
| `columnOrdering`     | on      | Its options, or `false`                                                                                |
| `columnSizing`       | on      | Its options, or `false`                                                                                |
| `rowSelection`       | on      | Its options, or `false`                                                                                |
| `bulkActions`        | off     | Its options; on when given. It needs `rowSelection`, so with `rowSelection: false` it warns and is off |
| `rowActions`         | off     | Its options; on when given                                                                             |
| `density`            | on      | Its options, or `false`                                                                                |
| `keyboardNavigation` | on      | Its options, or `false`. The table becomes a `grid` (see Accessibility)                                |

```tsx
// At module scope, like the columns. `archivePort` is a command port (see Commands).
const features = recordsPreset({
  sorting: { multi: false },
  mobileCards: false,
  rowActions: { actions: [{ id: "archive", label: "Archive" }], port: archivePort },
});
```

`crmPreset(options)` and `inventoryPreset(options)` are large lists: the records preset's options less `pagination`
(no pages, no cards by default), with `virtualization` on (its options, or `false`). The features that need your own
words are off unless given, so an existing list is unchanged:

| Preset            | Option          | Takes                                                                                              |
| ----------------- | --------------- | -------------------------------------------------------------------------------------------------- |
| `crmPreset`       | `filterBuilder` | `FilterBuilderOptions` (its columns). It turns `filtering` on too, with yours when given           |
| `crmPreset`       | `savedViews`    | `SavedViewsOptions` (`gridId`, and `store` or `service` to keep the views elsewhere)               |
| `crmPreset`       | `sideSheet`     | `SideSheetOptions`: one record at a time in a side sheet                                           |
| `inventoryPreset` | `importing`     | `ImportingOptions` (schema, fields, committer). It takes CSV and XLSX unless its `formats` say not |

```tsx
const features = crmPreset({
  filterBuilder: { columns: { stage: { kind: "enum", options: STAGES }, owner: { kind: "text" } } },
  savedViews: { gridId: "prospects" },
});
```

## State

Every table has every slice of state, whatever its features, so a slice can be controlled, saved or put in the URL in
one way ([ADR-0033](../../../../docs/decisions/ADR-0033-data-grid-state.md)). A slice whose feature is off is never
read.

| Slice                   | Holds                                                                               | Starts as                       |
| ----------------------- | ----------------------------------------------------------------------------------- | ------------------------------- |
| `sorting`               | TanStack's `SortingState`                                                           | `[]`                            |
| `columnFilters`         | TanStack's `ColumnFiltersState`                                                     | `[]`                            |
| `globalFilter`          | The search text                                                                     | `""`                            |
| `pagination`            | `{ kind: "offset", pageIndex, pageSize }` or `{ kind: "cursor", cursor, pageSize }` | Offset, page 0, 10 rows         |
| `columnVisibility`      | TanStack's `ColumnVisibilityState`                                                  | `{}`                            |
| `columnOrder`           | TanStack's `ColumnOrderState`                                                       | `[]`                            |
| `columnSizing`          | TanStack's `ColumnSizingState`                                                      | `{}`                            |
| `columnPinning`         | `{ start, end }`, logical sides                                                     | Both `[]`                       |
| `rowPinning`            | `{ top, bottom }`                                                                   | Both `[]`                       |
| `expanded`              | TanStack's `ExpandedState`                                                          | `{}`                            |
| `rowSelection`          | `GridRowSelection`: picked ids, or every row the query matches minus some           | `{ kind: "explicit", ids: [] }` |
| `density`               | `"compact"`, `"default"` or `"spacious"`                                            | `"default"`                     |
| `collapsedColumnGroups` | The ids of the collapsed column groups                                              | `[]`                            |

There are three ways in, and they combine:

1. **One pair per slice**, named as TanStack names them: `sorting` with `onSortingChange`, `columnFilters` with
   `onColumnFiltersChange`, and so on for every slice above, including `density` with `onDensityChange` and
   `collapsedColumnGroups` with `onCollapsedColumnGroupsChange`.
2. **The whole state**: `state` (any part of it) with `onStateChange`, which is told every change with the whole next
   state.
3. **`initialState`**: where the slices nobody controls start. A feature may set its own starting slices
   (`infiniteScroll()` starts on the first cursor page); the consumer's `initialState` wins over it. A feature that
   reads state from outside, such as `urlState()` reading the address, goes over both (`initialStateOf`).

For each slice the slice prop wins, then `state`, then the table's own store. `undefined` means "not controlled". Every
change also goes to the store, so a table that stops controlling a slice keeps its last value.

A change callback receives the next value, never TanStack's updater, and a change event `{ slice, source }`. The source
is `"user"` for a person's change, `"api"` for a change the grid makes itself, and `"reset"` when a new filter or
search resets the selection.

**A new order, filter or search opens the first page in the same update.** When `pagination()` or `infiniteScroll()`
is on and `sorting`, `columnFilters` or `globalFilter` changes away from the first page, the engine moves `pagination`
to the first page as part of that change. A server table's next query therefore asks for the first page straight away,
never for a stale page that would be cancelled. The pagination change reaches `onPaginationChange` with the source
`"api"`, and `onStateChange` is called once for the slice that changed and once more for `pagination`, both times with
the whole state after both changes.

```tsx
const [sorting, setSorting] = React.useState<GridState["sorting"]>([{ id: "name", desc: false }]);

<DataTable
  source={people}
  columns={columns}
  getRowId={(person) => person.id}
  aria-label="People"
  features={minimalPreset()}
  sorting={sorting}
  onSortingChange={setSorting}
  initialState={{ pagination: { kind: "offset", pageIndex: 0, pageSize: 25 }, columnVisibility: { email: false } }}
  onStateChange={(next, change) => {
    if (change.source === "user") savePreferences(next);
  }}
/>;
```

## Rows come from a server source

Sorting, filtering and searching always run on the server, whatever the row count
([ADR-0054](../../../../docs/decisions/ADR-0054-data-grid-queries-on-the-server.md)).

- **`source`**: a `GridQueryPort`, the read side under CQRS
  ([ADR-0034](../../../../docs/decisions/ADR-0034-data-grid-ports.md)). The grid sends a `GridQuery` and shows the page
  that comes back; TanStack's sorting, filtering and pagination are switched to manual. Pass one to every table.
- **`data`** is only for rows no server holds yet, such as a paste under review before it is sent: they show exactly
  as given. Nothing is sorted, filtered, searched or paged in the browser (#51, round 2; TanStack's client row models
  are not registered), so a table of `data` that lists a query feature (sorting, filtering, search, the filter
  builder, quick filters, faceting, pagination, infinite loading) warns once that it needs a `source`. A table with
  neither shows its empty state. Tests serve their rows through a fake server (`packages/ui/test/served-data-table.tsx`
  over `fakeGrid`), which answers through the API's engine.

```tsx
import type { GridPage, GridQuery } from "@repo/contracts";
import type { GridQueryPort } from "@repo/ui/components/data-table";

/** What the app's data layer offers. */
interface PeopleApi {
  query(query: GridQuery, signal: AbortSignal | undefined): Promise<GridPage<Person>>;
}

/** A read port over the app's API. Build it once: a new port object reloads the table. */
export function peopleSource(api: PeopleApi): GridQueryPort<Person> {
  return {
    capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
    load: async (query, { signal }) => {
      try {
        return { ok: true, value: await api.query(query, signal) };
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        return { ok: false, error: { code: "unavailable", message } };
      }
    },
  };
}
```

No ready-made adapter ships yet, so an app writes its port as above. Return a failure as a result, never by throwing:
the grid does not catch a rejected `load`, and the table would stay "loading".

A port that already holds a page can say so with the optional `peek(query)`: the page of that query, or `null`. The
grid reads it while rendering and shows that page without calling `load`, on the server too, so a server-rendered
table carries its rows instead of "Loading". `peek` must answer at once and fetch nothing; a table with
`infiniteScroll()` never reads it, because its rows are several pages. The admin todos page uses it to show the page
its route loader put in the cache (`apps/admin/src/features/todos/utils/todo-grid-source.ts`).

### The query a server receives

`GridQuery` is the wire contract in `@repo/contracts` (`packages/contracts/src/grid.ts`), validated by
`GridQuerySchema`. The grid builds it from the state (`internal/data-grid/source/grid-query-of.ts`):

| Part         | Comes from                                                                                                                  |
| ------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `sorting`    | `sorting`, each column with its `direction` and an explicit `nulls`: `meta.nulls`, else `sorting({ nulls })`, else `"last"` |
| `filter`     | `columnFilters`, as one `and` group, or `null` when none can be sent                                                        |
| `search`     | `globalFilter`, trimmed                                                                                                     |
| `pagination` | `pagination`, as it is                                                                                                      |
| `grouping`   | Always `[]` today                                                                                                           |

Each column filter becomes conditions by the shape of its value:

| Value                       | Conditions                                                                    |
| --------------------------- | ----------------------------------------------------------------------------- |
| Text                        | `contains`, the text trimmed                                                  |
| A number or a boolean       | `eq`                                                                          |
| A list                      | `in` (a select filter keeps a list of one)                                    |
| A `{ from, to }` date range | `gte` `from` and `lt` `to`, in epoch milliseconds; an open end sends no bound |

A date range is sent as `gte` its start and `lt` its end because that is the contract's calendar-day rule
([ADR-0038](../../../../docs/decisions/ADR-0038-data-grid-dates.md)). The days were already turned into instants in
the viewer's time zone, so the server never guesses a zone. A filter the contract cannot carry (empty text, a column id
the wire refuses, a value of another shape) is left out with a `filter-without-column` warning instead of breaking the
load.

Each new query cancels the one before it through its `AbortSignal`, and an answer to an older query is never shown over
a newer one.

## Commands

The write side is `GridCommandPort<TCommand>`: a command in, how it ended out. Under CQRS a command ends **applied**,
**rejected** (with a reason, and issues per row or cell) or in **conflict** (someone else changed the rows). It never
returns rows: after an applied command the grid reads its rows again through the read port.

| Command type      | Type                         | Sent by         | Carries                                            |
| ----------------- | ---------------------------- | --------------- | -------------------------------------------------- |
| `row.create`      | `GridRowCreateCommand<TRow>` | `draftRows()`   | `draftId`, `row`, `afterRowId`                     |
| `row.duplicate`   | `GridRowDuplicateCommand`    | `rowCommands()` | `target`                                           |
| `row.delete`      | `GridRowDeleteCommand`       | `rowCommands()` | `target`, `mode: "soft" \| "hard"`                 |
| `row.restore`     | `GridRowRestoreCommand`      | `rowCommands()` | `target`                                           |
| `row.move`        | `GridRowMoveCommand`         | `rowReorder()`  | `rowId`, `beforeRowId`                             |
| `row.action`      | `GridRowActionCommand`       | `rowActions()`  | `actionId`, `rowId`                                |
| `row.bulk-action` | `GridBulkActionCommand`      | `bulkActions()` | `actionId`, `target`                               |
| `cell.edit`       | `GridCellEditCommand`        | `editing()`     | `rowId`, `columnId`, `value`, `previous`, `origin` |

Every command has a `type` and a `commandId`, a random UUID by default (each feature takes its own `newCommandId` function; the default is `newGridCommandId`, which the spreadsheet's transactions use too). A
`target` is a `GridRecordTarget`: picked ids (`{ kind: "rows", rowIds }`), or every row the query matches
(`{ kind: "all-matching", queryKey, filter, search, excludedRowIds, count }`). It is never the loaded rows standing in
for "everything" (audit D1), and an action on every matching row asks the person to confirm the count first.

```tsx
import type { GridCommandPort, GridRowActionCommand } from "@repo/ui/components/data-table";

/** Archives a row on the server; the grid reads the rows again once the command applies. */
export function archivePortOf(archive: (rowId: string) => Promise<boolean>): GridCommandPort<GridRowActionCommand> {
  return {
    execute: async (command) =>
      (await archive(command.rowId))
        ? { kind: "applied", commandId: command.commandId }
        : { kind: "rejected", commandId: command.commandId, reason: "The row is locked", issues: [] },
  };
}
```

A port that throws, or a network that fails, is reported as "could not be sent", and what the person did is kept so
they can try again. A rejection shows its reason with "Try again", and a conflict shows "Reload"; the consumer decides
what a conflict means (answer 37).

## Loading, error, empty, refreshing and stale

A local table is always ready. A server table shows where its last load stands:

| State      | When                                                   | What shows                                                                                                                |
| ---------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Loading    | Before the first answer                                | Up to five rows of bones shaped like the columns, and `labels.loading` for assistive technology; the table is `aria-busy` |
| Refreshing | A new query is in flight; the old rows stay            | A line along the table's top and dimmed rows; `labels.refreshing` for assistive technology; the table is `aria-busy`      |
| Stale      | Refreshing, and the rows shown belong to another query | `labels.stale` instead of `labels.refreshing`                                                                             |
| Error      | The last load failed                                   | With no rows, the message and "Try again" in the body. With rows, the same above them, and they stay. Both `role="alert"` |
| Empty      | No rows                                                | `emptyMessage`, or `labels.noResults` when a search or a filter narrowed the rows                                         |

The error message is the port's `message`, or `labels.error` when it gave none. "Try again" loads the same query again.
The next page of an infinite scroll is not stale: it continues the same query.

## Column sizing

`columnSizing()` lets a reader resize columns. It is on in `recordsPreset()`, `crmPreset()`, `inventoryPreset()` and
`reviewQueuePreset()`; give it `false` to leave it out. With it, the table takes a fixed layout and every column its
width (its `size`, else `defaultWidth`), inside its `minSize` and `maxSize` (else `minWidth` and `maxWidth`).

```tsx
const features = [sorting(), columnSizing({ minWidth: 80 }), columnLayout(), pagination()];
```

| Option         | Default           | What it does                                                          |
| -------------- | ----------------- | --------------------------------------------------------------------- |
| `defaultWidth` | 150               | A column's width when neither its definition nor the reader sets one  |
| `minWidth`     | 60                | The narrowest a column may be, unless its definition says (`minSize`) |
| `maxWidth`     | 1000              | The widest a column may be, unless its definition says (`maxSize`)    |
| `step`         | 10                | How far an arrow key moves an edge, in the handle or the width field  |
| `largeStep`    | 50                | How far Shift with an arrow moves it                                  |
| `direction`    | the nearest `dir` | The text direction the handles assume                                 |
| `labels`       | English           | Its copy, over the language pack's                                    |

A column that sets `enableResizing: false` keeps its width, with no handle and no width commands. The features' own
icon columns (selection, row actions, the detail, sheet, pin, reorder, commands and status columns) do.

### How a reader resizes

| Where             | What                                                                                                                                                                                                                             |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The header's edge | A 12 px handle inside the column's edge, with the resize cursor. Drag it with a mouse, a pen or a finger                                                                                                                         |
| While dragging    | A guide down the visible rows and the width beside the edge ("184 px"); the page keeps the resize cursor                                                                                                                         |
| The keyboard      | Tab to the edge (a `separator` whose value is the width): arrows by `step`, Shift by `largeStep`, Home and End to the bounds, Enter to fit the content                                                                           |
| A double-click    | Fits the column to its content                                                                                                                                                                                                   |
| The column menu   | "Width: 184 px", then Fit to content, Set width…, Reset width; then Fit all columns and Reset all widths                                                                                                                         |
| Set width…        | A field below the edge (the kit's `NumberField`): type, step or scrub a width, which the column shows at once; Apply or Enter keeps it, Cancel, Escape or a press outside put it back. Focus returns to the column menu's button |
| The Layout menu   | With `columnLayout()`: Fit all columns and Reset all widths, above Reset layout                                                                                                                                                  |

Every command from a menu is announced ("Name is 240 pixels wide", "3 columns fitted to their content", "Every column
is back to its default width"). A drag and the keys are not: the handle's value says the width. Fit to content
measures the rows on screen, so a windowed table fits what it shows.

A group header's handle resizes its columns together, keeping their proportions; it has no menu. An end-pinned
column's handle sits on its inline start, the edge that moves, and its arrows are mirrored; so are they right to
left.

### How the handle shows itself

With a mouse or a pen, the line rests hidden, so a header row is not a row of dividers. While the pointer is over the
header row, every resizable edge shows a thin line (`--data-table-resize-line`); on touch, where nothing hovers, the
thin line always shows. Hovered, focused, dragged or with its width field open, the edge's line turns strong
(`--data-table-resize-active`, the accent). The line is drawn on the column's edge, where a divider between columns
would be, so the two line up. Under forced colours the line is `CanvasText`, and `Highlight` while dragged. Its
colour and opacity change in 150 ms, behind `motion-safe:`; nothing else moves.

### Keeping the widths

Widths are the `columnSizing` slice: control it, save it or restore it like any other. The grid's preferences
document keeps them as `columns.widths` (up to 10,000 px each), so a page wires them through
`useDataTablePreferences`:

```tsx
const { preferences, update } = useDataTablePreferences({ scope: { gridId: "people" }, columnIds });

<DataTable
  {...props}
  columnSizing={preferences.columns.widths}
  onColumnSizingChange={(widths) => update((current) => ({ ...current, columns: { ...current.columns, widths } }))}
/>;
```

A saved view (`savedViews()`) and a layout preset (`columnLayout()`) keep widths too, and Reset layout puts them back
as the table started.

### Where it does not reach yet

The analytics view (`grouping()`, `aggregation()`, `totals()`, so `financialPreset()` and `scorecardPreset()`) draws
its own header without the features' header parts, so it has no handles; `columnSizing()` there is registered but
does nothing. `matrixPreset()` leaves it out: its repeated day or lane columns keep one rhythm, and the feature's
`minWidth` would widen any narrower than 60 px. Spread it in with its own bounds when a matrix needs it:
`[...matrixPreset(), columnSizing({ minWidth: 40 })]`.

## Density

The `density` slice sets the row height of every table, with or without the `density()` feature; the feature only adds
the toolbar menu.

| Density    | Body cell padding | Header row | Virtual row estimate |
| ---------- | ----------------- | ---------- | -------------------- |
| `compact`  | `px-2 py-1`       | `h-8`      | 33 px                |
| `default`  | `px-2 py-2`       | `h-10`     | 41 px                |
| `spacious` | `px-3 py-3.5`     | `h-12`     | 53 px                |

The root element carries `data-density`, for styles.

## Visual design and motion

The DataTable follows the kit's design rules: `rules/06-product-design-and-discovery/38-design-rules.md` (strict
profile), `47-visual-design-system-and-art-direction.md` (surfaces, density), `48-interaction-motion-and-microinteractions.md`
(motion), `51-ux-first-interface-design-and-usability.md`, and `rules/02-platforms-and-technical-stack/07-ui-system.md`
(tokens, skeletons). `35-anti-slop-design-audit.md` was the audit.

### Surfaces

Every colour is a semantic token, or a mix of two (`styles/components.css`, `--data-table-*`), so each theme gets the
table without a role of its own. All of them are opaque, because pinned cells and the sticky header hide what scrolls
beneath them.

| Part                | Look                                                                                                      |
| ------------------- | --------------------------------------------------------------------------------------------------------- |
| Viewport            | The card surface, one border, `rounded-lg` (a surface, like a card); no shadow                            |
| Header              | A quiet tint of the surface, muted words in the medium weight, a divider that stays under a sticky header |
| Sorted header       | Its words in the full text colour, and the arrow                                                          |
| Row                 | A divider; a neutral tint on hover (rule 07: hover stays neutral); no zebra stripes                       |
| Selected row        | A light wash of the accent, so selection never reads as hover; `Highlight` under forced colours           |
| Pinned columns      | The row's own surface, hover and selection; the inner edge casts `--shadow-key`, mirrored right to left   |
| Numbers             | End-aligned columns use tabular figures, so digits line up                                                |
| Column menu trigger | With a mouse, hidden until its header is hovered or focused; always shown on touch, and to the keyboard   |
| Resize line         | On the column's edge; thin while the header row is hovered (always on touch), the accent when held        |
| Group and pivot     | The grouped view sits in the same frame as the plain table; totals use the medium weight, never bold      |
| Column dividers     | Only with `hasBorder`: a line in `--data-table-column-border`, the border a little quieter than a row's   |

### Column borders

`hasBorder` draws a line between every column, for a wide table read across a row (a ledger, a matrix of figures). It
is off by default, and it changes nothing else: the row dividers and the frame stay, and the phone cards of
`mobileCards()` have none.

```tsx
<DataTable source={members} columns={columns} getRowId={(member) => member.id} aria-label="Members" hasBorder />
```

- **The colour** is `--data-table-column-border` (`styles/components.css`), the semantic `--border` mixed a fifth of the
  way to transparent, so the rows still lead the eye and every theme, light or dark, gets it with no role of its own.
- **The line** is an inset shadow on the cell (`COLUMN_LINE_CLASS` in `table/data-table-cells.ts`), not a border, so it
  moves with a pinned cell or a sticky header; a collapsed table's borders stay where the column would be.
- **Where it goes.** A column divides at its inline end, and an end-pinned column at its inline start (where its resize
  handle is). The last column draws none, because the frame is its line; a pinned block's edge draws none, because
  its shadow carries one; and the column before the end block draws none, because the block's first column does. So
  no two lines ever meet. A group header's line is its leaves' outer edge, so it spans them. The tick and row-action
  columns follow the same rules. Each cell says where its line is in `data-column-border` (`end` or `start`).
- **The resize handle** is laid on the line: its own line, at its middle, sits on the divider, so hovering, focusing or
  dragging it lights the divider itself. The column before the end block, and the last column, keep the handle inside
  the cell, so nothing spills past the frame.
- **Right to left** mirrors every line (`rtl:` and logical `border-e` / `border-s`, `start-0` / `end-0`).
- **Forced colours** drop shadows. A cell that scrolls with the table divides with a `CanvasText` border; a header and
  a pinned cell, which stick, draw a `CanvasText` line of their own (`before:`), so it moves with them, and so does a
  pinned edge's, in place of its border.
- **Density** changes only the padding, so every density draws the same lines.
- **The grouped view** sets the lines once on its `table` (`TABLE_COLUMN_BORDER_CLASS`: every cell but the last of its
  row); **the pivot** divides every column after the row headers' at its start (`PIVOT_COLUMN_BORDER_CLASS`), so a
  column group's line spans its measures and a row-spanning corner needs none.

`hasBorder` is a prop, not a feature or a slice. It is the developer's choice of look for a table, like `maxHeight`,
not a reader's setting like density, so it is not in the saved preferences, the saved views or the URL. The presets
return feature lists and take no display props, so a preset table takes it beside them:
`<DataTable features={recordsPreset()} hasBorder />`.

### Motion

Motion only follows what the reader did; it never delays it. The rows are in their new place, and take input, at once:
an animation only shows where they came from. Nothing runs on the first render, so a server-rendered table hydrates
still. Rows animate only `transform` and `opacity` (a status flash, the cells' background), so no animation lays the
table out again, and nothing animates on scroll.

| Motion                          | Where                                      | Duration | Easing                                 | Purpose                               |
| ------------------------------- | ------------------------------------------ | -------- | -------------------------------------- | ------------------------------------- |
| Row enters (filter, page, tree) | `motion/use-row-motion.ts`, Web Animations | 180 ms   | `--ease-emphasized-enter` (decelerate) | Which rows are new                    |
| Row moves (sort, expand, panel) | same, FLIP on `transform`                  | 220 ms   | `--ease-emphasized-enter`              | Where each row went (continuity)      |
| Row leaves (filter, collapse)   | same, a still copy fades where it was      | 140 ms   | `--ease-emphasized-exit` (accelerate)  | What went                             |
| Status flash (saved, refused)   | same, the row's cells                      | 280 ms   | `--ease-emphasized-enter`              | Which row the save or refusal was for |
| Hover, selection                | `BODY_ROW_CLASS`, pinned cells             | 150 ms   | Tailwind's default                     | Colour only                           |
| Sort arrow turns                | `DataTableSortButton`                      | 200 ms   | `--ease-emphasized-enter`              | Ascending to descending               |
| Tree, group, detail chevrons    | their toggles                              | 200 ms   | Tailwind's default                     | Open or closed                        |
| Filter chip, bulk bar appear    | `motion/use-entrance.ts`                   | 150 ms   | `--ease-emphasized-enter`              | What the reader's action added        |
| Column menu trigger             | `HEADER_MENU_TRIGGER_CLASS`                | 150 ms   | Tailwind's default                     | Opacity only                          |
| Resize line                     | `DataTableResizeHandle`                    | 150 ms   | Tailwind's default                     | Opacity and colour only               |
| Loading bones                   | the kit's `Skeleton` and `skeleton-region` | 2.2 s    | the kit's sweep                        | Loading, shaped like the rows         |
| Refreshing line                 | `data-table-refresh-bar`                   | 1.4 s    | `--ease-overlay-emphasized`            | Unknown duration, no fake progress    |
| Rows dim while refreshing       | the table's bodies                         | 150 ms   | Tailwind's default                     | The rows shown are being replaced     |

Every one-off animation is under 300 ms and none bounces (rules 38 and 48); the two loops are progress feedback and
end with the load. The menus, dialogs and the side sheet animate through the kit's Base UI parts.

The row motion (`planRowMotion` in `motion/row-motion.ts`, a pure plan, tested on its own) holds still:

- on the first render, and on a render that changed no row (an announcement);
- under `prefers-reduced-motion`, and where the browser has no Web Animations API;
- in a windowed body (virtualised rows or columns), where rows mount as the reader scrolls;
- for 150 ms after a scroll;
- for rows the reader cannot see, and for a move longer than the visible band;
- when one change would animate more than 80 rows (`ROW_MOTION_LIMIT`): they simply appear;
- for ghosts of more than 12 leaving rows (`ROW_GHOST_LIMIT`): they go at once while the rest close the gap;
- in a body of more than 500 rows (`ROW_MEASURE_LIMIT`), which is never measured;
- for moves while `rowReorder()` is on, because dnd-kit moves those rows itself.

A whole page replaced (paging, a new search with no row in common) fades in with nothing left behind. A change that
comes while rows still move stops that motion first. There is no stagger.

Under reduced motion every one of these is off: the classes sit behind `motion-safe:`, the Web Animations are never
started, the bones are still and the refreshing line is a still line. `__tests__/data-table-motion.test.ts` checks
the source for an unguarded utility, for any Web Animation outside the row motion, and for the CSS animations' reduced
rule.

## Accessibility

### Table, grid or treegrid

Without `keyboardNavigation()` the table is a native `<table>`, and each control in it is its own tab stop. With it, the
table is a `grid` (the WAI-ARIA grid pattern): one cell, or that cell's only control, is the tab stop, and the keys
below move it. The first header cell is the tab stop until the person moves. With `expanding()` as well, the table is a
`treegrid`.

| Key                        | Does                                        |
| -------------------------- | ------------------------------------------- |
| ArrowUp, ArrowDown         | One row up or down, header rows included    |
| ArrowLeft, ArrowRight      | One column; swapped in a right-to-left page |
| PageUp, PageDown           | `pageRows` rows, 10 by default              |
| Home, End                  | The row's first or last cell                |
| Ctrl or Cmd with Home, End | The grid's first or last cell               |
| Ctrl or Cmd with an arrow  | To that edge of the grid                    |
| Enter or F2                | Into a cell that has several controls       |
| Tab, Shift+Tab             | Inside a cell, from one control to the next |
| Escape                     | Out of a cell's controls, back to the cell  |

The keys are the spreadsheet's key map (`resolveGridKey` in `@repo/ui-kit-logic`, [SPREADSHEET.md](SPREADSHEET.md)), so
the two agree. Cmd is the modifier on macOS and iOS, Ctrl elsewhere (answer 51); the other one does nothing. Shift with
a move moves the same way, since a table selects rows, not ranges.

Nothing moves past an edge. A control that uses the arrows itself (a text field, a select, a resize handle) keeps
them. Moving to a row or a column a virtual window has not mounted scrolls it in first, then focuses it.

Features add their own keys: Shift with Enter on a sort button adds the column to the sort; ArrowRight and ArrowLeft
open and close a tree row; Shift+F10 or the ContextMenu key opens a row's context menu; Space lifts, the arrows move and
Space drops a dragged column or row, and Escape cancels; Escape clears the search and closes a detail panel.

### Row and column indices

`aria-rowindex` and `aria-colindex` come from the display order, not the data order (audit D2). A body row's index
counts the header rows, the rows pinned to the top, the page's offset and the row's place among the shown rows, so it
stays right after sorting, paging, pinning and windowing. A cell's index is its place among the visible leaf columns,
pinned blocks included, so it stays right after reordering, hiding and column windowing. The table carries
`aria-rowcount` (the header rows plus the total, or `-1` when the server does not count) and `aria-colcount`.

Sorted headers carry `aria-sort`. A column's `meta.description` is read after its header's name. In a treegrid each row
carries `aria-level`, `aria-posinset` and `aria-setsize`. Those attributes are valid on treegrid rows only, so in a
plain table the rows carry `data-level`, `data-posinset` and `data-setsize` and the tree cell says the place in words.

### Announcements, direction and motion

- **Announcements.** Each table has one polite live region, and features speak through it (`runtime.announce`): a
  sort, the number of matching rows after a filter or a search, a page move, the selection count, a column hidden or
  moved, an appended page, a command applied. A repeated message is heard again.
- **Right to left.** Pinned columns stick to their logical side (`inset-inline-start`, `inset-inline-end`) and cast
  their shadow the right way. The arrow keys, the column window, the resize handles and the column-move commands read
  the nearest `dir` attribute, so a right-to-left page needs no option.
- **Reduced motion.** Smooth scrolling, the toggles' rotation, the sort arrow, the entrances and the spinners run under
  `motion-safe:` only, and the row motion never starts (see [Visual design and motion](#visual-design-and-motion)).

## Server rendering and hydration

`DataTable` is a client component that also renders on the server. The tests render each feature with
`renderToString` and hydrate it without a mismatch. What keeps the two renders equal:

- Feature setup runs after mount, never on the server.
- Element ids come from `React.useId`.
- Dates render as ISO 8601 (UTC) on the server and while hydrating, then in the viewer's language and zone
  (`DataTableDateText`). A date filter reads days in UTC until hydration, unless `filtering({ timeZone })` names a zone.
- Text sorts in a fixed locale (`sorting({ locale })`, `"en"` by default), never the runtime's own.
- `mobileCards()` switches between the cards and the table with CSS only, never with `matchMedia` during render.
- `virtualization()` windows the server render for its `height` and `width`, so the first browser render mounts the
  same rows (see [VIRTUALIZATION.md](VIRTUALIZATION.md)).
- The keyboard's tab stop and the sticky header's height are set after mount.

## Labels for other languages

The core copy is the `labels` prop (`GridLabels`): `empty`, `noResults`, `loading`, `refreshing`, `stale`, `error`,
`retry` and `columnMenu(column)`. Each feature takes its own copy in its options, and the English defaults are exported
(`DEFAULT_SORTING_LABELS`, `DEFAULT_PAGINATION_LABELS` and so on). Copy that holds a number is a function, so each
language forms its own plurals. Give only what differs.

```tsx
<DataTable
  source={people}
  columns={columns}
  getRowId={(person) => person.id}
  aria-label="Orang"
  labels={{ empty: "Tiada baris", loading: "Memuatkan baris" }}
  features={[
    sorting({ locale: "ms", labels: { sortHint: "Isih" } }),
    pagination({
      labels: {
        range: (from, to, total) => `${String(from)}–${String(to)} daripada ${total === null ? "banyak" : String(total)}`,
      },
    }),
  ]}
/>
```

## How not to use it

- **Do not expect new feature options to apply.** The list is read on the first render. Changing the feature ids
  remounts the table, which loses every slice nobody controls; changing only a feature's options is ignored. Build the
  list once, and control the state you must keep.
- **Do not build a new `source` on every render.** The read side loads again whenever the port object changes, so a
  port made during render loads for ever. Build it at module scope or in `useMemo`.
- **Do not give a table `data` to query.** Pass a `source`: the server sorts, filters and searches (ADR-0054); `data`
  rows only show as given. With both, `source` wins and `data` is ignored.
- **Do not use `detailPanel()` and `expanding()` together.** They share the `expanded` slice, so opening a tree row
  would open its panel too.
- **Do not give a local table cursor pages or `infiniteScroll()`.** Local rows page by offset: the pager replaces a
  cursor pagination, and infinite scroll does nothing. Both warn.
- **Do not treat hidden columns as protection.** `meta.access` and `withAccess` only leave a column out of the table;
  the data is already in the browser, so the server must refuse what a person may not read.
- **Do not repeat row ids.** The grid throws, because a duplicate sends a selection or an edit to the wrong row.
- **Do not compute business values in a cell renderer.** The consumer computes them and the cell shows them. A derived,
  read-only column is `createDataTableColumnHelper<TRow>().computed(id, { header, compute })`.
- **Do not import `internal/data-grid/*` from an app**.

## Every feature

One line each. The options, slots and parts are in [FEATURE-REGISTRY.md](FEATURE-REGISTRY.md#built-in-features), and
how features combine is in [FEATURE-COMPATIBILITY.md](FEATURE-COMPATIBILITY.md).

- `sorting()`: sort by one column or several, with empty values in a fixed place.
- `filtering()`: text, select, multi-select and date-range filters in the toolbar.
- `globalSearch()`: one debounced search field over every column.
- `pagination()`: offset or cursor pages, with the pager in the footer.
- `infiniteScroll()`: append the next cursor page of a server table as the reader nears the end.
- `columnVisibility()`: hide and show columns from a toolbar menu and each header menu.
- `columnSizing()`: resize columns by pointer, keyboard or an exact width, and fit them to their content.
- `columnPinning()`: freeze columns at the start or the end.
- `columnGroups()`: collapse and expand column groups.
- `columnOrdering()`: reorder columns by drag, keyboard or buttons, each within its pinned block.
- `columnLayout()`: named layout presets, and a reset to the first layout.
- `rowSelection()`: tick rows one by one, in a Shift range, by page, or every matching row.
- `bulkActions()`: commands on the selection, through a command port.
- `rowActions()`: a menu of actions per row, and the same in its context menu.
- `expanding()`: tree rows with a toggle, an indent and the tree keys.
- `detailPanel()`: a panel below a row, opened from a toggle at its start.
- `sideSheet()`: one row at a time in a side sheet.
- `rowPinning()`: pin rows to the top or the bottom.
- `rowReorder()`: put rows in a manual order, as move commands.
- `draftRows()`: start new rows, fill them in and save them as create commands.
- `rowCommands()`: duplicate, delete (softly with Undo, or for good) and restore rows.
- `rowStatus()`: a status indicator at each row's start.
- `editing()`: edit cells in place, checked, shown at once and sent as `cell.edit` commands, with Undo and Redo
  ([EDITING.md](EDITING.md)).
- `density()`: a toolbar menu for compact, default or spacious rows.
- `mobileCards()`: the rows as cards below a breakpoint.
- `keyboardNavigation()`: the WAI-ARIA grid keys.
- `virtualization()`: mount only the rows, and optionally the columns, in view.

The column helpers are not features. `createDataTableColumnHelper()` adds `computed`, `template` and `dynamic` columns
to TanStack's helper, and `withAccess(columns, canSee)` marks the columns a person may not see.
