// The columns and the density the admin chose for the todos table, kept in this browser between visits, through the
// grid's own preferences (`useDataTablePreferences`, the same as the web todos page): a versioned document per grid,
// reconciled with the table's columns, so a column that is gone is dropped with a warning instead of misread. The
// server does not know them, so it renders the defaults, and the saved choice is read once the page runs in the
// browser, so hydration matches.
//
// Before #51 the table kept its own key, `admin.todos.table.v1`. The grid's migrations cannot read it: it is under
// another key, and its density says `default` where the old DataTable's said `comfortable`. So this adapter moves it
// once: after the grid's document is read, a choice under the old key is written into it and the old key goes.

import { type GridDensity, type GridState, useDataTablePreferences } from "@repo/ui/components/data-table";
import { useEffect } from "react";
import { z } from "zod";

/** The grid's id, under which the browser keeps the choice. */
export const TODOS_GRID_ID = "admin.todos";

/** Where the table kept its choice before the grid's preferences, moved from once. */
export const OLD_TABLE_PREFERENCES_KEY = "admin.todos.table.v1";

/** The ids of the table's own columns, whose visibility is kept. */
const TODO_COLUMN_IDS: readonly string[] = ["title", "done", "createdAt", "updatedAt"];

/** The choice of columns and density. */
export interface TablePreferences {
  readonly columnVisibility: GridState["columnVisibility"];
  readonly density: GridDensity;
}

/** Nothing chosen: every column, at the usual density. */
export const DEFAULT_TABLE_PREFERENCES: TablePreferences = { columnVisibility: {}, density: "default" };

/** What the old key held, as it was written. A part that cannot be read falls back to its default; the rest still counts. */
const OldTablePreferencesSchema = z.object({
  columnVisibility: z.record(z.string(), z.boolean()).catch({}),
  density: z.enum(["compact", "default", "spacious"]).catch("default"),
});

/** The choice the old key holds, or `null` when it is not JSON. */
function readOldTablePreferences(saved: string): TablePreferences | null {
  try {
    return OldTablePreferencesSchema.catch(DEFAULT_TABLE_PREFERENCES).parse(JSON.parse(saved));
  } catch {
    return null;
  }
}

/** The kept choice, and the function that keeps a new one. */
export function useTablePreferences(): readonly [TablePreferences, (next: TablePreferences) => void] {
  const { preferences, status, update } = useDataTablePreferences({
    scope: { gridId: TODOS_GRID_ID },
    columnIds: TODO_COLUMN_IDS,
  });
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

  // Once the grid's document is read, so the move adds to it rather than racing it. The old key goes either way: what
  // it held is in the document now, or it could not be read.
  useEffect((): void => {
    if (status !== "loaded") return;
    const saved = window.localStorage.getItem(OLD_TABLE_PREFERENCES_KEY);
    if (saved === null) return;
    const old = readOldTablePreferences(saved);
    if (old !== null) {
      update((current) => ({
        ...current,
        density: old.density,
        columns: { ...current.columns, visibility: old.columnVisibility },
      }));
    }
    window.localStorage.removeItem(OLD_TABLE_PREFERENCES_KEY);
  }, [status, update]);

  return [shown, save];
}
