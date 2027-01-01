// Which column's width field is open in each grid. "Set width…" lives in the header menu, which closes as it is
// chosen, so the field opens beside the header instead, from the resize handle, which stays mounted. The menu item
// and the handle are two parts of the feature rendered apart; this store is what joins them. One feature may serve
// several grids (a feature list at module scope), so the open column is kept per grid id.

/** The open width field of each grid. */
export interface GridWidthEditorStore {
  /** Opens the field of `columnId` in the grid, closing any other of the grid's. */
  readonly open: (gridId: string, columnId: string) => void;
  /** Closes the grid's field, if one is open. */
  readonly close: (gridId: string) => void;
  /** The column whose field is open in the grid, or `null`. */
  readonly openColumn: (gridId: string) => string | null;
  /** Calls `listener` after every change; returns the function that stops it. */
  readonly subscribe: (listener: () => void) => () => void;
}

/** An empty store: no field open anywhere. */
export function createGridWidthEditorStore(): GridWidthEditorStore {
  const opened = new Map<string, string>();
  const listeners = new Set<() => void>();
  /** Tells every listener. */
  const notify = (): void => {
    for (const listener of listeners) listener();
  };
  return {
    open: (gridId: string, columnId: string): void => {
      opened.set(gridId, columnId);
      notify();
    },
    close: (gridId: string): void => {
      if (opened.delete(gridId)) notify();
    },
    openColumn: (gridId: string): string | null => opened.get(gridId) ?? null,
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return (): void => {
        listeners.delete(listener);
      };
    },
  };
}
