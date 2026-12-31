// Where a key moves the active cell of a DataTable in grid mode (spec §5.12 keyboard navigation, the WAI-ARIA grid
// pattern). Pure: positions are 0-based over the navigable rows (the header rows, then the shown rows) and the visible
// leaf columns. The renderer turns positions into cells and mounts what a window has not.

/** A cell's place in the navigable grid. */
export interface GridCellPosition {
  readonly row: number;
  readonly column: number;
}

/** The navigable grid's size and how a page moves. */
export interface GridNavigationBounds {
  readonly rows: number;
  readonly columns: number;
  /** Rows a PageUp or PageDown moves. */
  readonly pageRows: number;
  /** Whether the page reads right to left, which swaps ArrowLeft and ArrowRight. */
  readonly rtl: boolean;
}

/** The key and whether the platform's command modifier (Cmd on macOS, Ctrl elsewhere) was held. */
export interface GridNavigationKey {
  readonly key: string;
  readonly command: boolean;
}

/** Keeps `value` within `0` and `size - 1`. */
function clampIndex(value: number, size: number): number {
  return Math.min(Math.max(value, 0), Math.max(size - 1, 0));
}

/** A position moved by `rows` and `columns`, kept inside the grid. */
function moved(position: GridCellPosition, bounds: GridNavigationBounds, rows: number, columns: number): GridCellPosition {
  return {
    row: clampIndex(position.row + rows, bounds.rows),
    column: clampIndex(position.column + columns, bounds.columns),
  };
}

/** Where one key moves a position, given whether the command modifier was held. */
type GridMove = (position: GridCellPosition, bounds: GridNavigationBounds, command: boolean) => GridCellPosition;

/** The keys the grid handles. */
const MOVES = new Map<string, GridMove>([
  ["ArrowUp", (position: GridCellPosition, bounds: GridNavigationBounds): GridCellPosition => moved(position, bounds, -1, 0)],
  ["ArrowDown", (position: GridCellPosition, bounds: GridNavigationBounds): GridCellPosition => moved(position, bounds, 1, 0)],
  [
    "ArrowLeft",
    (position: GridCellPosition, bounds: GridNavigationBounds): GridCellPosition =>
      moved(position, bounds, 0, bounds.rtl ? 1 : -1),
  ],
  [
    "ArrowRight",
    (position: GridCellPosition, bounds: GridNavigationBounds): GridCellPosition =>
      moved(position, bounds, 0, bounds.rtl ? -1 : 1),
  ],
  [
    "PageUp",
    (position: GridCellPosition, bounds: GridNavigationBounds): GridCellPosition => moved(position, bounds, -bounds.pageRows, 0),
  ],
  [
    "PageDown",
    (position: GridCellPosition, bounds: GridNavigationBounds): GridCellPosition => moved(position, bounds, bounds.pageRows, 0),
  ],
  [
    "Home",
    (position: GridCellPosition, _bounds: GridNavigationBounds, command: boolean): GridCellPosition => ({
      row: command ? 0 : position.row,
      column: 0,
    }),
  ],
  [
    "End",
    (position: GridCellPosition, bounds: GridNavigationBounds, command: boolean): GridCellPosition => ({
      row: command ? bounds.rows - 1 : position.row,
      column: bounds.columns - 1,
    }),
  ],
]);

/**
 * Where `key` moves the active cell from `position`, or `null` when the grid does not handle the key (so the browser
 * or the cell's control does). Arrows move one cell, PageUp and PageDown a page of rows, Home and End to the row's
 * first and last cell, and with the command modifier to the grid's first and last cell. Nothing moves past an edge.
 */
export function nextGridPosition(
  key: GridNavigationKey,
  position: GridCellPosition,
  bounds: GridNavigationBounds,
): GridCellPosition | null {
  if (bounds.rows === 0 || bounds.columns === 0) return null;
  const move = MOVES.get(key.key);
  return move === undefined ? null : move(moved(position, bounds, 0, 0), bounds, key.command);
}
