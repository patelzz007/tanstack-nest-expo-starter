# Virtualisation

`virtualization()` mounts only the rows, and optionally the scrolling columns, that the viewport shows; spacers stand
in for the rest (issue #51, spec §5.11, [ADR-0048](../../../../docs/decisions/ADR-0048-data-grid-virtualisation.md)).
It is one feature in the same table as every other, not a separate table variant, so it combines with pinning,
detail panels, keyboard navigation and the rest.

Why one renderer: the old engines had four table variants (plain, draggable columns, draggable rows, virtual) that
could not be combined. Here the windowing happens inside the one `DataTable` renderer, on TanStack Virtual's core
`Virtualizer` through the kit's own hook (`hooks/use-core-virtualizer.ts`), because `useVirtualizer` returns functions
the React Compiler cannot memoise safely.

## Options

From `internal/data-grid/features/virtualization/virtualization.ts`:

| Option              | Default                     | Effect                                                                                                               |
| ------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `rows`              | `true`                      | Window the rows. `false` turns it off; an object sets the row options.                                               |
| `rows.estimateSize` | By density: 33, 41 or 53 px | A row's height before it is measured.                                                                                |
| `rows.overscan`     | 8                           | Rows mounted beyond each edge of the viewport.                                                                       |
| `columns`           | `false`                     | Window the scrolling columns too. `true` uses the defaults; an object sets them.                                     |
| `columns.overscan`  | 2                           | Columns mounted beyond each edge.                                                                                    |
| `height`            | 480                         | The viewport's height in pixels when the table has no `maxHeight`, and the height the server renders the window for. |
| `width`             | 1024                        | The viewport's width the server renders the column window for.                                                       |

```tsx
<DataTable
  source={lines}
  columns={columns}
  getRowId={(line) => line.id}
  aria-label="Order lines"
  features={[sorting(), columnSizing(), virtualization({ rows: { estimateSize: 41 }, columns: true, height: 600 })]}
/>
```

A window needs a bounded height, so the scroll box takes `maxHeight` if given, else `height`. With `columns`, the
feature registers TanStack's column sizing, because a column window needs each column's width before it is mounted.

## How the renderer windows

The parts are in `packages/ui/src/components/data-table/`: `virtual/use-data-table-windows.ts` makes the two windows,
`table/data-table-body.tsx`, `table/data-table-head.tsx` and `table/data-table-colgroup.tsx` render them, and
`virtual/use-head-height.ts` and `virtual/use-window-focus.ts` keep the header height and the focus.

Both virtualizers are created on every render, so the hooks run in the same order whatever the features; without the
feature they are disabled and every row and column is mounted.

### One `<tbody>` per row

In a windowed body each mounted row is a `<tbody>` of its own (`data-slot="data-table-row-group"`), holding the row
and the row its features add below it, such as a detail panel. The virtualiser measures that `<tbody>`, so a row with
an open panel is measured as one item and rows may differ in height. Items are keyed by row id, so a measured height
follows its row after a sort. The space before and after the window is a spacer `<tbody aria-hidden="true">` with one
row of that height.

### The sticky header and pinned rows

The whole `<thead>` sticks to the top of the scroll box, so grouped header rows stay stacked and there is no band
between the header and the first row. Rows pinned to the top are a `<tbody>` of their own
(`data-slot="data-table-pinned-top"`) that sticks under the header at `top: var(--data-table-head-height)`; rows
pinned to the bottom stick at the bottom (`data-table-pinned-bottom`). Both stay outside the window. The header's
height is kept in `--data-table-head-height` on the scroll box by a `ResizeObserver`, so the pinned rows meet the
header with no gap and no overlap at any density or number of header rows.

### Pinned columns and the column window

Only the scrolling (unpinned) columns are windowed. Each row and each header row renders its start-pinned cells, a
spacer cell, the window's cells, a spacer cell and its end-pinned cells; pinned columns are always mounted and stick to
their logical side. A group header cut by the window spans only its mounted columns.

Whenever a feature registers column sizing (always, with a column window), the table has `table-layout: fixed`, its
total width, and a `<colgroup>` with one `<col>` per mounted column plus the spacers' widths. Why: in a fixed layout
the widths come from the `<col>` elements, so a header cut by the window, or a spacer standing in for unmounted
columns, never changes a column's width.

### Server rendering

Both virtualizers start from an initial rectangle of `width` by `height`. The server has no viewport, so it renders
the window that rectangle shows, and the first browser render, before any layout effect, computes the same window.
That is why the markup matches and hydration finds no mismatch. Choose `height` close to the real viewport, so the
server window covers what the reader first sees.

### Focus and `runtime.reveal`

When the window unmounts the row that held focus, the browser drops focus to the page. `use-window-focus.ts` keeps the
last focused cell (its row and column ids); once that row is mounted again and focus is still nowhere, focus goes back
to the same cell, or its first control, without scrolling. If the person moved focus elsewhere meanwhile, it stays
there.

### Rows kept mounted

A feature can name rows the window must keep mounted wherever the viewport scrolls, through its `keepMounted` slot:
`rowIds(table)` says which, and `subscribe(table, listener)` says when that changes, so the table renders again. The
window's `rangeExtractor` (`keptRange` in `virtual/use-data-table-windows.ts`) widens the mounted run to reach each
kept row, so the mounted rows stay one run and the spacers before and after it stay true. `rowReorder()` keeps the
row being dragged, from the pick-up to the drop or the cancel, so dnd-kit never loses the node it moves and a keyboard
drag never loses focus. The run can grow long while a row is held far from the viewport; it shrinks back on the drop.

`runtime.reveal(rowId)` scrolls a row into view by id: in a window it first scrolls the virtualiser to the row's
index, so the row mounts, then scrolls the mounted row into view (`block: "nearest"`). It works on an unwindowed table
too, and ignores an unknown id.

### Scrolling back on a new query

The scroll box goes back to the top when the filter or the search changes, because the rows below may no longer
exist. A new order or page keeps the scroll position.

### Right to left

The column virtualiser reads the direction from the nearest `dir` attribute and counts the columns from the right.
Pinned columns use `inset-inline-start` and `inset-inline-end`, so they stick to the correct side with no option.

### Keyboard navigation inside a window

With `keyboardNavigation()`, a key that moves to a row or column the window has not mounted reveals it first: the row
through `runtime.reveal`, the column through the column virtualiser. The move waits, and focus lands on the cell once
it is mounted. `aria-rowindex` and `aria-colindex` count the display order, so a screen reader hears the true place of a
cell in a window (audit D2). If the active row scrolls out of the window, the first header cell becomes the tab stop.

### No blank band

Three things keep the viewport free of empty space: the header sticks as a whole, so the first row starts right under
it; the pinned rows stick at the header's measured height; and the spacer after the window is the remaining height,
never less than 0, so the last row reaches the bottom with no space after it.

## Testing

jsdom lays nothing out: every size is 0 and no scroll event follows a scroll. Mock what the virtualiser reads, as
`components/data-table/virtual/__tests__/data-table-virtualization.test.tsx` and
`components/data-table/keyboard/__tests__/data-table-keyboard.test.tsx` do:

| Mock                                            | Why                                                             | Value in the tests                                                 |
| ----------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------ |
| `Element.prototype.clientHeight`, `clientWidth` | The viewport's size                                             | 400 and 800                                                        |
| `HTMLElement.prototype.offsetHeight`            | Each row group's measured height, and the header's height       | 40                                                                 |
| `Element.prototype.scrollHeight`, `scrollWidth` | The scroll range                                                | 40 × (rows + 1), and 4000                                          |
| `HTMLElement.prototype.getBoundingClientRect`   | Element sizes read through it, such as by auto-size             | 150 × 40, or 100 × 40                                              |
| `Element.prototype.scrollTo`                    | Set `scrollTop` or `scrollLeft`, then dispatch a `scroll` event | The keyboard tests dispatch it on the next task, as a browser does |

- **Keep `estimateSize` consistent with the mocked heights.** If rows are estimated at 41 but measure 40, the window
  and the mocked scroll height disagree. The keyboard test sets `virtualization({ rows: { estimateSize: 40 } })` to
  match `offsetHeight` 40 and a `scrollHeight` of 40 × 501 for 500 rows and a header.
- **Scroll inside `act`**: set `scrollTop` (or `scrollLeft`, negative in a right-to-left page) and fire `scroll` on the
  viewport (`[data-slot="data-table-viewport"]`).
- **Restore the mocks** after each test (`vi.restoreAllMocks()`).
- `ResizeObserver` and `IntersectionObserver` are stubbed for every test in `packages/ui/test/setup.ts`.
- **Check hydration** with `hydrateFromServer` (`components/data-table/__tests__/hydrate.tsx`): it renders to a
  string, hydrates, and returns React's recoverable errors and the console errors, which should both be empty.
- **Assert on ids and indices**, such as `tbody tr[data-row-id]` and `aria-rowindex`, not on pixel positions.

## Performance notes and limits

- **The window covers rendering only.** Sorting, filtering and the row models run over all the rows, and on every
  render the engine walks every loaded row id (for the selection) and checks that no id repeats. Those passes grow with
  the data, not with the window.
- **Set `estimateSize` to the real row height** of your density and content. A wrong estimate makes the scrollbar jump
  as rows are measured.
- **Overscan trades memory for smoothness**: more rows beyond the edges mean fewer blank frames on a fast scroll, and
  more mounted cells.
- **Fix column widths.** With only rows windowed and no column sizing, columns size to the mounted rows' content and
  can shift while scrolling. Add `columnSizing()`, or window the columns.
- **Auto-size measures only the mounted rows**, and leaves a column the window has not mounted at its width.
- **`mobileCards()` draws its cards outside the window**, in batches (50 by default, `batchSize`) with a "Show more"
  button, so a long unpaged table mounts one batch of cards, not a card for every row.
- **A server table windows what it has loaded**: one page, or every page `infiniteScroll()` has appended.
- **No benchmark exists yet.** ADR-0048's targets of 100,000 rows and 500 columns have not been measured.

Related: [DATA-TABLE.md](DATA-TABLE.md), [FEATURE-COMPATIBILITY.md](FEATURE-COMPATIBILITY.md).
