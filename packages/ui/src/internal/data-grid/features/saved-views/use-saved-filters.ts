"use client";

// The saved-filter menu's state (FIL-016), over the saved-filters service: the list, read after mount and again after
// every command. Which saved filter the grid shows is not stored anywhere: it is the one that matches the same rows as
// the grid's filter and search now (`gridQueryKey`), so it stays right whatever changed the filter.

import type { GridFilterGroup } from "@repo/contracts";
import {
  gridQueryKey,
  type SavedFilterCommand,
  type SavedFilterCommandResult,
  type SavedFilterEntry,
  type SavedFiltersService,
} from "@repo/ui-kit-logic";
import * as React from "react";

/** The grid's filter tree and search: what "save" keeps. */
export interface GridFilterAndSearch {
  readonly filter: GridFilterGroup | null;
  readonly search: string;
}

/** The menu's state and what it can do. */
export interface SavedFiltersState {
  readonly status: "loading" | "ready";
  /** The saved filters, by name for display. */
  readonly filters: readonly SavedFilterEntry[];
  /** The saved filter that matches what the grid shows, or `null`. */
  readonly active: SavedFilterEntry | null;
  /** Runs a command, then reads the list again. */
  run(command: SavedFilterCommand): Promise<SavedFilterCommandResult>;
}

/** The saved filters, by name in the locale. */
function byName(list: readonly SavedFilterEntry[], collator: Intl.Collator): readonly SavedFilterEntry[] {
  return list.toSorted((left, right) => collator.compare(left.name, right.name));
}

/** The menu's state over the service, for the grid's current filter and search. */
export function useSavedFilters(service: SavedFiltersService, current: GridFilterAndSearch, locale?: string): SavedFiltersState {
  const [filters, setFilters] = React.useState<readonly SavedFilterEntry[] | null>(null);
  const collator = React.useMemo(() => new Intl.Collator(locale, { sensitivity: "base", numeric: true }), [locale]);

  const reload = React.useCallback(async (): Promise<void> => {
    const list = await service.list();
    setFilters(byName(list, collator));
  }, [service, collator]);

  React.useEffect(() => {
    // A list that arrives after the menu unmounted, or after the service changed, is dropped.
    let alive = true;
    void service.list().then((list: readonly SavedFilterEntry[]): void => {
      if (alive) setFilters(byName(list, collator));
    });
    return (): void => {
      alive = false;
    };
  }, [service, collator]);

  const run = async (command: SavedFilterCommand): Promise<SavedFilterCommandResult> => {
    const result = await service.execute(command);
    await reload();
    return result;
  };

  const key = gridQueryKey(current);
  const list = filters ?? [];
  const active = list.find((entry) => gridQueryKey(entry) === key) ?? null;
  return { status: filters === null ? "loading" : "ready", filters: list, active, run };
}
