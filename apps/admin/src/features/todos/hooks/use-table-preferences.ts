// The columns and the density the admin chose for the todos table, kept in this browser between visits, through the
// grid's own preferences (`useDataTablePreferences`, the same as the web todos page): a versioned document per grid,
// reconciled with the table's columns, so a column that is gone is dropped with a warning instead of misread. The
// server does not know them, so it renders the defaults, and the saved choice is read once the page runs in the
// browser, so hydration matches.

import { type GridDensity, type GridState, useDataTablePreferences } from "@repo/ui/components/data-table";

/** The grid's id, under which the browser keeps the choice. */
export const TODOS_GRID_ID = "admin.todos";

/** The ids of the table's own columns, whose visibility is kept. */
const TODO_COLUMN_IDS: readonly string[] = ["title", "done", "createdAt", "updatedAt"];

/** The choice of columns and density. */
export interface TablePreferences {
  readonly columnVisibility: GridState["columnVisibility"];
  readonly density: GridDensity;
}

/** Nothing chosen: every column, at the usual density. */
export const DEFAULT_TABLE_PREFERENCES: TablePreferences = { columnVisibility: {}, density: "default" };

/** The kept choice, and the function that keeps a new one. */
export function useTablePreferences(): readonly [TablePreferences, (next: TablePreferences) => void] {
  const { preferences, update } = useDataTablePreferences({ scope: { gridId: TODOS_GRID_ID }, columnIds: TODO_COLUMN_IDS });
  const shown: TablePreferences = {
    columnVisibility: preferences.columns.visibility,
    density: preferences.density ?? DEFAULT_TABLE_PREFERENCES.density,
  };
  /** Keeps the columns shown and the density; the rest of the document stays as it is. */
  const save = (next: TablePreferences): void =>
    update((current) => ({
      ...current,
      density: next.density,
      columns: { ...current.columns, visibility: next.columnVisibility },
    }));
  return [shown, save];
}
