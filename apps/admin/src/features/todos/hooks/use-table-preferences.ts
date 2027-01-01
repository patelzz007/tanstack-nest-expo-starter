// The columns and the density the admin chose for the todos table, kept in this browser between visits. The server does
// not know them, so it renders the defaults, and the saved choice is read once the page runs in the browser (through
// `useSyncExternalStore`, whose server snapshot is the defaults, so hydration matches). Another tab's change follows.
// TODO(#51 wiring): savedViews() or preferences — the grid's own preferences track replaces this once it is wired.

import type { GridDensity, GridState } from "@repo/ui/components/data-table";
import { useMemo, useSyncExternalStore } from "react";
import { z } from "zod";

/** Where the choice is kept. Versioned, so a later shape starts afresh instead of misreading this one. */
export const TABLE_PREFERENCES_KEY = "admin.todos.table.v1";

/** What is kept. A part that cannot be read falls back to its default, and the rest still counts. */
const TablePreferencesSchema = z.object({
  columnVisibility: z.record(z.string(), z.boolean()).catch({}),
  density: z.enum(["compact", "default", "spacious"]).catch("default"),
});

/** The choice of columns and density. */
export interface TablePreferences {
  readonly columnVisibility: GridState["columnVisibility"];
  readonly density: GridDensity;
}

/** Nothing chosen: every column, at the usual density. */
export const DEFAULT_TABLE_PREFERENCES: TablePreferences = { columnVisibility: {}, density: "default" };

/** The components that show the choice, told when it changes in this tab. */
const listeners = new Set<() => void>();

/** A choice the browser refused to store (full, or turned off): it lasts until the page is left. */
let unsaved: string | null = null;

/** Follows the choice in this tab and in others. An unrelated change in another tab gives the same snapshot. */
function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return (): void => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** The kept text, or `null`. A string, so an unchanged choice is the same snapshot. */
function readSaved(): string | null {
  return unsaved ?? window.localStorage.getItem(TABLE_PREFERENCES_KEY);
}

/** Nothing is kept on the server. */
function readNothing(): string | null {
  return null;
}

/** The choice that `saved` holds; the defaults for nothing, or for what is not JSON. */
export function parseTablePreferences(saved: string | null): TablePreferences {
  if (saved === null) return DEFAULT_TABLE_PREFERENCES;
  try {
    return TablePreferencesSchema.catch(DEFAULT_TABLE_PREFERENCES).parse(JSON.parse(saved));
  } catch {
    return DEFAULT_TABLE_PREFERENCES;
  }
}

/** Keeps a choice, and tells the components that show it. */
function save(next: TablePreferences): void {
  const text = JSON.stringify(next);
  try {
    window.localStorage.setItem(TABLE_PREFERENCES_KEY, text);
    unsaved = null;
  } catch {
    unsaved = text;
  }
  for (const listener of listeners) listener();
}

/** The kept choice, and the function that keeps a new one. */
export function useTablePreferences(): readonly [TablePreferences, (next: TablePreferences) => void] {
  const saved = useSyncExternalStore(subscribe, readSaved, readNothing);
  const preferences = useMemo((): TablePreferences => parseTablePreferences(saved), [saved]);
  return [preferences, save];
}
