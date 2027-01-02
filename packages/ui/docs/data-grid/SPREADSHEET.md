# Spreadsheet: selection, keyboard, row selection and the component

## Purpose

A spreadsheet is worked with the keyboard and the mouse: a cell is clicked, a range is dragged or extended with Shift,
the arrows move, Ctrl/Cmd+C copies. This guide covers the model under those gestures: which cells are selected, which
rows a bulk action reaches, and what each key does. The model is framework-free, so the web's `Spreadsheet` and
`DataTable` and the native kit share it, and it can be tested without a browser.

## Scope

It covers (spec §5.7 "Selection", §5.8 "Bulk selection semantics", owner answers 51 and 56):

- the **cell selection**: one cell, a rectangular range and several ranges, each with an anchor and a focus, plus the
  active cell; extending with Shift or a drag; whole rows, whole columns and everything; moving by cell, page, row
  edge, grid edge and edge of the data; Tab and Enter; following ids when rows or columns change;
- the **selection layout**: the row and column ids in display order and the pinned column counts;
- the **row selection scope**: picked rows, and everything matching a query, with exclusions and a count confirmation;
- the **keyboard map**: Excel-style keys as data, Cmd on macOS and Ctrl elsewhere, and the table below, generated from
  the map.

The model does not touch the DOM: focus, `aria-activedescendant`, scrolling, the pointer events and the drawing of the
selection belong to the web component, described in [The Spreadsheet component](#the-spreadsheet-component) below
(Phases 6 and 7). Editing, the clipboard and undo are in [TRANSACTIONS.md](TRANSACTIONS.md) and
[CLIPBOARD.md](CLIPBOARD.md); formulas in [FORMULA-ENGINE.md](FORMULA-ENGINE.md); formats in
[FORMATTING.md](FORMATTING.md).

## Architecture

The domain lives in `packages/ui-kit-logic/src/data-grid/`:

| Folder and file                 | What it holds                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------------------------ |
| `selection/selection-layout.ts` | `GridSelectionLayout`: ids → indices, pinned regions; duplicate ids throw (Phase 1's id checks)  |
| `selection/cell-selection.ts`   | `GridCellSelection`, `GridCellRange`, `GridCellRef`, and every selection operation               |
| `selection/selection-scope.ts`  | `SelectionScope` (picked rows or everything matching), `planBulkAction`, `isBulkTargetConfirmed` |
| `keyboard/grid-platform.ts`     | `GridPlatform` (`mac` or `other`), the `GridPlatformPort`, `gridPlatformFromName`                |
| `keyboard/key-map.ts`           | `GRID_KEY_BINDINGS`: the map as data, and the `GridKeyCommand` union                             |
| `keyboard/resolve-key.ts`       | `resolveGridKey`: a key press as plain data → a typed command                                    |
| `keyboard/navigation.ts`        | `navigateGridSelection`: a navigation command applied to the selection                           |
| `keyboard/key-table.ts`         | `renderGridKeyTable`: the documentation table                                                    |

Everything is pure and immutable: an operation takes a selection and a layout and returns a new selection. Nothing
reads the DOM, a clock or `navigator`; the platform comes through `GridPlatformPort`, which a web adapter fills from
`navigator.userAgentData.platform` or `navigator.platform`.

### The cell selection

A `GridCellRef` names a cell twice: by row and column id, and by its index in the layout's display order. A range has
a `kind`:

| Kind      | Covers                                 | Made by                                   |
| --------- | -------------------------------------- | ----------------------------------------- |
| `cells`   | The rectangle between anchor and focus | A click, a drag, Shift+click, Shift+arrow |
| `rows`    | Every column of the rows between them  | A row header, Shift+Space                 |
| `columns` | Every row of the columns between them  | A column header, Ctrl/Cmd+Space           |
| `all`     | The whole grid                         | Ctrl/Cmd+A, or rows and columns together  |

The **invariants**, held by every operation and checked by `isValidGridCellSelection` in a fast-check property over
long random sequences (spec §11.4):

- a range always contains its anchor and its focus;
- the active cell is inside the active (last) range;
- every cell's index is its id's index in the layout;
- a selection holds at most `GRID_MAX_SELECTION_RANGES` (64) ranges; adding one more drops the oldest.

**Virtualised rows.** The layout lists every row of the data set, not only the rows on screen, so Page Down, Ctrl/Cmd+End
and a range of 100,000 rows work by index. The view scrolls the active cell or the focus into view itself.

**Reconciling.** After a sort, a filter, a deleted row or a hidden column, `reconcileGridSelection` moves each cell to
its id's new index; a cell whose row or column has gone moves to the nearest index still there. When no cell is left,
the selection is `null`.

**Pinned columns.** Pinned columns sit first and last in the layout's column order, so the arrows walk across them like
any other column. `gridColumnRegion` says whether a column is pinned at the start, at the end, or scrolls, so the view
knows when scrolling would not reveal it.

**Ctrl/Cmd+arrow** follows Excel: from a filled cell beside a filled cell, to the end of that run; otherwise to the next
filled cell; and to the grid's edge when there is none. The view passes `isEmpty(rowIndex, columnIndex)`; without it,
the jump goes to the edge.

**Tab and Enter.** With one cell selected, Tab moves along the row and on to the next row, Enter moves down, both
stopping at the grid's edge. With a larger range, the active cell cycles inside the range and the selection stays.

### The row selection scope

Two different things must never be the same boolean (spec §5.8):

```ts
type SelectionScope =
  | { kind: "explicit"; queryKey: string; ids: ReadonlySet<string> }
  | { kind: "all-matching"; queryKey: string; excluded: ReadonlySet<string>; total: number | null };
```

- Picking rows, one by one or with the header checkbox over the loaded rows, is always `explicit`.
- "Select all N matching" is `all-matching`, tied to the query's identity (`queryKey`, a stable key of its filters and
  search). Deselecting a row then excludes it.
- A new `queryKey` (other filters or search) resets the scope: `reconcileSelectionScope` reports `reset: true`.
  Sorting and paging must not change the key.
- The count is exact for picked rows, and the server's total less the exclusions for everything matching. The total is
  floored at the rows already known to match, so a stale total never counts fewer rows than were picked. An unknown
  total (cursor paging) is `null`.

`planBulkAction(scope)` gives the bulk action's target: `{ kind: "rows", rowIds }` for picked rows, or
`{ kind: "all-matching", queryKey, excludedRowIds, count }`, which carries a **confirmation** of the count (answer 56):
the view asks "Apply to 20,000 matching rows?" first. The `ApplyBulkAction` command refuses to run on everything
matching unless its confirmation names the same query and count (`isBulkTargetConfirmed`). Selecting 20 loaded rows of
20,000 can only ever reach those 20 ids.

### The keyboard

`resolveGridKey(input, { platform, direction })` takes the fields of a key event as plain data (`key`, `code`, the
modifier flags) and returns a `GridKeyCommand`, or `null` when the grid should leave the key alone:

- the shortcut modifier is **Cmd on macOS and Ctrl elsewhere** (answer 51). On a Mac, Ctrl+C is not Copy; elsewhere,
  the Windows key is not a shortcut;
- Alt never takes part in a shortcut, so AltGr (Ctrl+Alt) and Option still type characters;
- a letter shortcut falls back to the physical key (`code`) on a keyboard whose letters are not Latin;
- in a right-to-left grid the left and right arrows swap;
- one printable character with no shortcut modifier is `{ type: "type", text }`: Excel's type-to-edit.

`navigateGridSelection` applies the navigation commands (moves, pages, Tab and Enter, select all, rows, columns) and
reports `handled: false` for the rest, which go to editing, the clipboard and the history.

## Keyboard reference

The table is generated from `GRID_KEY_BINDINGS` by `renderGridKeyTable()`, and a test compares it with this section, so
the two cannot drift. Change the map, then paste the new table here.

<!-- grid-keyboard-table:start -->

| Action                                                       | Windows and Linux                                              | macOS                      |
| ------------------------------------------------------------ | -------------------------------------------------------------- | -------------------------- |
| Move one cell                                                | `↑`, `↓`, `←`, `→`                                             | `↑`, `↓`, `←`, `→`         |
| Extend the selection by one cell                             | `Shift+↑`, `Shift+↓`, `Shift+←`, `Shift+→`                     | `⇧↑`, `⇧↓`, `⇧←`, `⇧→`     |
| Jump to the edge of the data                                 | `Ctrl+↑`, `Ctrl+↓`, `Ctrl+←`, `Ctrl+→`                         | `⌘↑`, `⌘↓`, `⌘←`, `⌘→`     |
| Extend the selection to the edge of the data                 | `Ctrl+Shift+↑`, `Ctrl+Shift+↓`, `Ctrl+Shift+←`, `Ctrl+Shift+→` | `⌘⇧↑`, `⌘⇧↓`, `⌘⇧←`, `⌘⇧→` |
| Go to the first cell of the row                              | `Home`                                                         | `Home`                     |
| Extend to the first cell of the row                          | `Shift+Home`                                                   | `⇧Home`                    |
| Go to the last cell of the row                               | `End`                                                          | `End`                      |
| Extend to the last cell of the row                           | `Shift+End`                                                    | `⇧End`                     |
| Go to the first cell of the grid                             | `Ctrl+Home`                                                    | `⌘Home`                    |
| Extend to the first cell of the grid                         | `Ctrl+Shift+Home`                                              | `⌘⇧Home`                   |
| Go to the last cell of the grid                              | `Ctrl+End`                                                     | `⌘End`                     |
| Extend to the last cell of the grid                          | `Ctrl+Shift+End`                                               | `⌘⇧End`                    |
| Move one page                                                | `Page Up`, `Page Down`                                         | `Page Up`, `Page Down`     |
| Extend the selection by one page                             | `Shift+Page Up`, `Shift+Page Down`                             | `⇧Page Up`, `⇧Page Down`   |
| Next cell along the row (inside a range: cycle through it)   | `Tab`                                                          | `Tab`                      |
| Previous cell along the row (inside a range: cycle back)     | `Shift+Tab`                                                    | `⇧Tab`                     |
| Next cell down the column (inside a range: cycle through it) | `Enter`                                                        | `Return`                   |
| Cell above (inside a range: cycle back)                      | `Shift+Enter`                                                  | `⇧Return`                  |
| Edit the active cell                                         | `F2`                                                           | `F2`                       |
| While editing: enter the value in every selected cell        | `Ctrl+Enter`                                                   | `⌘Return`                  |
| Cancel the edit                                              | `Esc`                                                          | `Esc`                      |
| Clear the selected cells                                     | `Delete`, `Backspace`                                          | `⌦`, `⌫`                   |
| Select everything                                            | `Ctrl+A`                                                       | `⌘A`                       |
| Copy                                                         | `Ctrl+C`                                                       | `⌘C`                       |
| Cut                                                          | `Ctrl+X`                                                       | `⌘X`                       |
| Paste                                                        | `Ctrl+V`                                                       | `⌘V`                       |
| Undo                                                         | `Ctrl+Z`                                                       | `⌘Z`                       |
| Redo                                                         | `Ctrl+Y`, `Ctrl+Shift+Z`                                       | `⌘Y`, `⌘⇧Z`                |
| Fill down from the top row of the selection                  | `Ctrl+D`                                                       | `⌘D`                       |
| Fill right from the first column of the selection            | `Ctrl+R`                                                       | `⌘R`                       |
| Select the whole columns                                     | `Ctrl+Space`                                                   | `⌘Space`                   |
| Select the whole rows                                        | `Shift+Space`                                                  | `⇧Space`                   |

<!-- grid-keyboard-table:end -->

## How to use it

```ts
import {
  createGridSelectionLayout,
  gridCellById,
  navigateGridSelection,
  resolveGridKey,
  selectGridCell,
} from "@repo/ui-kit-logic";

const layout = createGridSelectionLayout({ rowIds, columnIds, pinnedStartColumnCount: 1 });
const clicked = gridCellById(layout, "row-7", "qty");
let selection = clicked === null ? null : selectGridCell(clicked);
const command = resolveGridKey(
  {
    key: event.key,
    code: event.code,
    shiftKey: event.shiftKey,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    altKey: event.altKey,
  },
  { platform: platformPort.platform(), direction },
);
if (command !== null) {
  const result = navigateGridSelection(selection, layout, command, { pageRows: visibleRowCount });
  if (result.handled) selection = result.selection;
  // else: hand the command to editing, the clipboard or the history
}
```

Rebuild the layout when the rows, their order or the columns change, then call `reconcileGridSelection`.

For row selection, keep a `SelectionScope` beside the query, call `reconcileSelectionScope(scope, queryKey, total)`
whenever the query or its total changes, and build a bulk action from `planBulkAction(scope)`, showing its
`confirmation` before an action on everything matching.

## How not to use it

- Do not store a selection by DOM element or by rendered row: rendered rows come and go with virtualisation.
- Do not test `event.metaKey || event.ctrlKey`: it makes Ctrl+C copy on a Mac. Resolve through `resolveGridKey`.
- Do not represent "all matching" as a boolean beside a list of loaded rows, and do not hand a bulk action the loaded
  rows when everything matching is selected.
- Do not change the `queryKey` for a sort or a page change: it would reset a selection the person still wants.

## Dependencies

`zod` (layout counts, totals). No React, DOM or router. The selection model depends on nothing else in the grid; the
keyboard depends on the selection types; the transactions depend on the selection scope's bulk target.

## Examples

- `packages/ui-kit-logic/src/data-grid/__tests__/spreadsheet-interactions.test.ts`: the spec's interaction sequences
  driven through these modules, with macOS and Windows/Linux keys.
- `selection/__tests__/selection-scope.test.ts`: "20 loaded of 20,000 matching".

## Testing requirements

- Unit tests per module, 100% on all four coverage measures.
- fast-check properties: a range always contains its anchor and focus (and the active cell its range) after any
  sequence of operations and layout changes; the all-matching count is never below the picked rows and resets on a new
  query identity.
- Every documented key resolves to its command on both platforms (`key-table.test.ts`), and this section's table
  equals `renderGridKeyTable()` (`key-table-docs.test.ts`).
- The §11.3 interaction sequences, macOS and Windows/Linux separately.

## Known limitations

- Cmd+Space on macOS opens Spotlight unless the person changed it, so the browser never sees it; Ctrl/Cmd+Space follows
  answer 51's rule literally. A column header click selects a column too.
- Tab and Enter cycle inside the active range only, not across several ranges.
- Ctrl/Cmd+End goes to the last cell of the grid, not to the last cell that holds data.
- Copy of several ranges is refused, as in Excel.
- The selection does not yet know merged cells or hidden rows inside a range (none exist yet).

## Red flags and anti-patterns

- A `querySelector` in selection or navigation code.
- `selectedAll: boolean` anywhere near a bulk action.
- A key handler that checks `navigator.platform` itself instead of using the platform port.
- A selection kept across a filter change without `reconcileSelectionScope`.

## The Spreadsheet component

`Spreadsheet` (`@repo/ui/components/spreadsheet`, ADR-0049's explicit entry) is the second public data component
beside `DataTable` (Phase 0 answer 1). It edits typed records as a sheet with A1 addresses, several sheets with
cross-sheet formulas (answer 32), and sends every change out as a transaction.

### Using it

```tsx
import type { GridCommandPort, GridQueryPort } from "@repo/ui-kit-logic";
import {
  Spreadsheet,
  spreadsheetPreset,
  validation,
  type SpreadsheetCellValidator,
  type SpreadsheetColumn,
} from "@repo/ui/components/spreadsheet";

interface Line {
  readonly id: string;
  readonly item: string;
  readonly amount: number | string | null;
}

const columns: readonly SpreadsheetColumn<Line>[] = [
  { id: "item", header: "Item", accessor: (line) => line.item, type: "text", pin: "start" },
  {
    id: "amount",
    header: "Amount",
    accessor: (line) => line.amount,
    type: "number",
    formulas: true,
    format: { type: "currency", currency: "MYR" },
  },
];

const validator: SpreadsheetCellValidator = {
  validate: ({ value }) => (Number(value) < 0 ? { ok: false, message: "Amounts can't be negative" } : { ok: true }),
};

// `source` reads the lines from the app's API and `commandPort` saves each change there; an app builds both in its
// application layer over @repo/query.
function Budget(props: { readonly source: GridQueryPort<Line>; readonly saves: GridCommandPort }): React.JSX.Element {
  return (
    <Spreadsheet
      source={props.source}
      commandPort={props.saves}
      columns={columns}
      getRowId={(line) => line.id}
      features={[...spreadsheetPreset(), validation({ validator })]}
      locale="en-MY"
    />
  );
}
```

There is no `data` prop (#51, round 2): the records' sheet always reads its rows through a `source`, as a `DataTable`
does, and a sheet with a `commandPort` saves every change. `onTransaction` still tells of each change, for a sheet
whose edits stay in the browser. A formula column holds `=` text in the record (`"=SUM(B1:B3)"`); the workbook works it out. An `accessor` also gets
the row the record sits on now (`{ rowNumber }`), so a formula about its own row stays right when rows are reordered. Money is in major units
(`12.5` is RM 12.50); the display converts to exact minor units for the shared currency formatter. A `date` column
holds calendar dates as epoch days.

### Rows from the server: sort, filter and search

The owner's rule (ADR-0054): sorting, filtering and searching always run on the server, the Spreadsheet's too. A
sheet of records therefore takes a `source`, the same `GridQueryPort` a `DataTable` reads:

```tsx
import { Spreadsheet, type GridQueryPort, type SpreadsheetColumn } from "@repo/ui/components/spreadsheet";

const columns: readonly SpreadsheetColumn<Line>[] = [
  { id: "item", header: "Item", accessor: (line) => line.item, type: "text" },
  { id: "amount", header: "Amount", accessor: (line) => line.amount, type: "number", field: "amountMinor" },
  // Worked out in the browser, so the server cannot sort or filter by it (`field` is `null` for a formula column).
  { id: "double", header: "Double", accessor: (_line, { rowNumber }) => `=B${rowNumber}*2`, formulas: true },
];

function Budget(props: { readonly source: GridQueryPort<Line> }): React.JSX.Element {
  return (
    <Spreadsheet
      source={props.source}
      columns={columns}
      getRowId={(line) => line.id}
      initialQuery={{ sort: { columnId: "amount", direction: "desc" } }}
    />
  );
}
```

Above the sheet a bar of the kit's own controls (a search field, a **Sort by** select, a **Filter by** select with its
condition and value; no browser-native control) builds the grid query. The server answers the rows in its order and
the sheet shows them:

| Part      | What goes to the server                                                                          |
| --------- | ------------------------------------------------------------------------------------------------ |
| Sort by   | One column and direction, empty values last: `sorting: [{ field, direction, nulls: "last" }]`    |
| Filter by | One condition: text **contains** or **is**; numbers **is**, **is more than** or **is less than** |
| Search    | The trimmed words, in `search`                                                                   |
| The page  | The first `pageSize` rows (1,000 by default, the most one page holds), offset page 0             |

- Typing pauses 250 ms before the query goes, so a word is one request. A number filter applies only once its words
  read as a number; until then the field says "Type a number to filter by." and nothing is sent.
- A column is sorted and filtered by its `field` (its id by default). A formula column has none: the browser works it
  out, so the server cannot order or test it. Filters are offered for `text` and `number` columns; the other types
  only sort. What the port cannot do (`capabilities.sorting`, `filtering`, `search`) is not offered.
- The row count says what came: "8 rows", or "The first 1,000 rows of 2,345" when more match than one page holds;
  "Loading rows…", "Updating rows…", or why the rows did not come, with **Try again**.
- On the server the render waits for the first page (the port's `preload`, as the DataTable does), so the HTML
  carries the rows in the server's order and with the starting query.
- Edits still go out through `commandPort` (and the showcase's `changeRow` PATCH): nothing about writing changes.

**Why the server.** The browser never holds more than the page it shows, so a sort or filter there would be wrong for
every sheet larger than a page, and slow long before that ([PERFORMANCE.md](PERFORMANCE.md)). One query model for the
DataTable and the Spreadsheet also means one API, one set of tests of its semantics, and one SSR path.

**Formulas over rows the server orders.** Formulas are worked out in the browser, over the rows the page holds, in the
order shown. References are positional, as in any spreadsheet: `B3` is whatever record sits on row 3 now. So:

- a formula about its own row is built from `rowNumber` (`=C${rowNumber}*D${rowNumber}`), and stays right after any
  sort or filter;
- a range over rows (`=SUM(D1:D4)`) covers the rows now on 1 to 4: after a sort or filter it adds other records, and
  rows the filter left out are not in the sheet at all;
- a new sort, filter or search replaces the sheet's rows: the sheet starts again and its undo history goes.

A sheet whose formulas name other rows by position (a quote's subtotal, a workbook whose other sheets read the
records' sheet by address) must not be reordered. Its port says it sorts, filters and searches nothing
(`capabilities` all `false`), so the bar offers none of them and only counts the rows, and the server answers the rows
in their stored order. Its edits go through the `commandPort`, so the server's next answer holds them and the sheet
keeps what the person typed. A formula that names a row of a sheet whose rows have not come yet (another tab reading
the records' sheet) shows `#REF!` until they come, then is worked out.

In the admin showcase every sheet reads the API: the workbook scenarios (Stock Mix, Fourplex Pro Forma, Retail P&L
Outlook, Category Forecast, Project Budget, Family Budget) and the quote read their first sheet from the dataset's
workbook (`QUERY /showcase-datasets/:id/workbook/:sheetId`) and save each typed cell to it
(`PATCH …/workbook/:sheetId/cells`); a field that belongs to a dataset row (a confidence, a growth, a decision) is saved
to that row. The product sheet, the budget, the stock allocation and the rota read dataset rows and save row changes.
The other tabs of a workbook are built from the dataset's description, and their edits stay in the browser.

### Features

| Feature            | Needs            | What it adds                                                                                                                       |
| ------------------ | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `rangeSelection()` |                  | Drag, Shift to extend, Ctrl/Cmd to add a range, row and column headers, select all                                                 |
| `clipboard(opts)`  | `rangeSelection` | Copy, cut, paste (TSV and plain text only), the paste preview; `pastePolicy`, `confirmAbove`, `clipboard` (a `GridClipboard` port) |
| `editing()`        | `rangeSelection` | Typing, F2, Enter, Tab, Escape, Ctrl/Cmd+Enter for the range, Delete                                                               |
| `history(opts)`    | `editing`        | Undo and redo per sheet, `limit` 100 by default (answer 48)                                                                        |
| `fillHandle()`     | `editing`        | The fill handle, Ctrl/Cmd+D and R, the toolbar's fills                                                                             |
| `formatting(opts)` |                  | The format menu (`currency` for its Currency choice) and conditional `rules`                                                       |
| `formulas(opts)`   |                  | Formulas in `formulas: true` columns, `functions`, `limits`, `names`; names in the name box                                        |
| `validation(opts)` | `editing`        | The consumer's `SpreadsheetCellValidator`: `validate`, `validateAsync`, `asyncColumns`                                             |
| `sheets()`         |                  | Add, rename and remove sheets; without it the tabs only switch                                                                     |

`spreadsheetPreset()` is every feature but `validation`, which needs the consumer's rules. A feature missing what it
needs is turned off with a warning, never an error (answer 30).

### Architecture

The domain decides and the adapters translate. Every rule is in `packages/ui-kit-logic/src/data-grid/workbook/`:

| File                     | What it holds                                                                                                                                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `workbook.ts`            | `SpreadsheetWorkbook`, the aggregate: sheet documents and the formula engine kept in step; commands (execute, undo, redo, settle, retry, keep theirs, dismiss, sheets, names, cell formats) and queries |
| `workbook-column.ts`     | Column kinds, typed text to value and back, formula inputs, fill kinds                                                                                                                                  |
| `workbook-display.ts`    | What a cell shows in its format and the viewer's locale; the value conditional rules read                                                                                                               |
| `workbook-validation.ts` | The validator port, the paste validator (moving copied formulas), Ctrl/Cmd+Enter, read-only guards                                                                                                      |
| `fill-plan.ts`           | Fill down, up, left, right and the fill handle's drag as FillRange commands                                                                                                                             |
| `selection-summary.ts`   | The status bar's count, sum, average, min and max in GridDecimal                                                                                                                                        |

The web side is in `packages/ui`:

| File                                                                     | Role                                                                      |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `internal/data-grid/features/spreadsheet/spreadsheet-features.ts`        | The features, the preset, the capabilities the view reads                 |
| `internal/data-grid/features/spreadsheet/use-spreadsheet-controller.ts`  | The application layer: intents in, workbook commands out                  |
| `internal/data-grid/features/spreadsheet/spreadsheet-keyboard.ts`        | Keyboard adapter: DOM key → `GridKeyInput`; the editor's keys             |
| `internal/data-grid/features/spreadsheet/spreadsheet-pointer.ts`         | Pointer adapter: what an event is over, select mode, edge scroll          |
| `internal/data-grid/features/spreadsheet/use-spreadsheet-virtualizer.ts` | Row window; the active row always rendered                                |
| `internal/data-grid/adapters/platform/web-grid-platform.ts`              | `GridPlatformPort` from `navigator.userAgentData` or `navigator.platform` |
| `internal/data-grid/adapters/clipboard/web-grid-clipboard.ts`            | `GridClipboard` over the Clipboard API, text only                         |
| `internal/data-grid/adapters/ids/web-grid-ids.ts`                        | Transaction ids from `crypto.randomUUID`                                  |
| `components/spreadsheet/*.tsx`                                           | The grid, toolbar, formula bar, tabs, status bar, paste dialog, issues    |

`useGrid` takes the records in (and throws for duplicate row or column ids); `useGridState` holds the `selection` and
`activeSheet` slices, each controllable with `selection`/`onSelectionChange` and `activeSheet`/`onActiveSheetChange`,
or both with `state`/`onStateChange`.

### Changes out

Every applied change calls `onTransaction({ sheetId, kind, transaction, document })`: `kind` is `change`, `undo`,
`redo` or `retry`, and `document` is the sheet's document after it. With a `commandPort`
(`GridCommandPort<GridTransactionCommand>`), the records' sheet is server-backed: each transaction is sent, its cells
marked Saving; an applied answer clears the mark, a rejection rolls the change back and lists it with Try again and
Dismiss, and a conflict shows both values with Keep mine, Keep theirs and Dismiss. Undo waits while a save is pending
and refuses an irreversible change, saying so. A port that throws counts as a rejection (`unreachable`), so nothing is
lost.

### Accessibility

- The WAI-ARIA grid pattern: `role="grid"` with `aria-rowcount` and `aria-colcount` counting the headers, rows with
  their true `aria-rowindex` under virtualisation, row and column headers, `aria-selected` with ranges on,
  `aria-readonly` and `aria-invalid` on cells.
- One tab stop; `aria-activedescendant` names the active cell, which is always rendered. Focus goes to the editor when
  it opens and back to the grid when it closes.
- Every result and refusal is announced in the status bar's `role="status"` region and shown there.
- An editor's refusal is its accessible description; error values give their reason in the formula bar, not only in a
  tooltip; save marks carry visually hidden words.
- Keyboard: everything is reachable; toolbar buttons name their shortcut in `aria-keyshortcuts` (Cmd on macOS, Ctrl
  elsewhere). Sheet tabs are a tab list with roving focus, arrows mirrored right to left.
- `dir="rtl"` swaps the arrows and mirrors sticky columns through logical insets; smooth scrolling only without reduced
  motion.

### Known limitations of the component

- `columns`, `features`, `sheets` and `sheetName` are read once, when it mounts; give it a new `key` to change them.
- A new page from the `source` (another sort, filter or search, or rows a write changed) that differs from what the
  sheet shows restarts that sheet (its history goes); the same rows keep it.
- Rows keep the order they come in (the server sorts them); no inserting or deleting rows from the Spreadsheet yet.
- The records' sheet shows one page (`pageSize`, at most 1,000 rows), one sort and one filter condition.
- Columns are not virtualised; a sheet of thousands of columns draws them all.
- In the editor the arrows move the caret (Excel's edit mode); Enter, Tab and Escape leave it.
- Ctrl/Cmd+Enter checks only the synchronous rules; asynchronous rules run for single-cell edits.
- Cut clears the cells at once (as Google Sheets does on paste, Excel waits); a cut formula pasted elsewhere moves its
  references like a copy.
- Conditional formatting applies to the records' sheet only.
- A grid with no height (inside a hidden panel) draws no rows until it is shown.
- Words come from the kit's `UiKitLabels` packs (the `dataGrid` family's `spreadsheet`), with the `labels` prop over them
  and English defaults without a provider ([ACCESSIBILITY.md](ACCESSIBILITY.md)).
