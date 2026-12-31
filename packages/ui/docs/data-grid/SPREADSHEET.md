# Spreadsheet: selection, keyboard and row selection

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

It does not cover the DOM: focus, `aria-activedescendant`, scrolling, the pointer events and the drawing of the
selection belong to `packages/ui` (Phase 6 wiring). Editing, the clipboard and undo are in
[TRANSACTIONS.md](TRANSACTIONS.md) and [CLIPBOARD.md](CLIPBOARD.md).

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
