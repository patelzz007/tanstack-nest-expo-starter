// Edge adapters that need no platform: they run in the browser, on the server and on the phone. Browser adapters
// (storage, clipboard, the viewer's zone) live in `@repo/ui`; the data source over HTTP lives in `@repo/query`.

import type { GridPage, GridQuery } from "@repo/contracts";

import type { GridCallOptions, GridClock, GridLoadError, GridQueryPort, GridWarnings } from "../ports/grid-ports";
import { gridErr, gridOk, type GridResult } from "../types/grid-result";
import type { GridWarning } from "../types/grid-warning";

/** The runtime's own clock. */
export const systemGridClock: GridClock = { now: (): number => Date.now() };

/** A clock that reads what it is set to, for tests and for deterministic rendering. */
export interface FixedGridClock extends GridClock {
  set(epochMs: number): void;
}

/** A clock fixed at `epochMs` until `set` moves it. */
export function createFixedGridClock(epochMs: number): FixedGridClock {
  let current = epochMs;
  return {
    now: (): number => current,
    set: (next: number): void => {
      current = next;
    },
  };
}

/** Writes each warning to the console, in every environment (answer 30). */
export const consoleGridWarnings: GridWarnings = {
  warn: (warning: GridWarning): void => {
    console.warn(`[data-grid] ${warning.code}: ${warning.message}`);
  },
};

/** Warnings kept in memory, for tests and for a consumer that shows them itself. */
export interface MemoryGridWarnings extends GridWarnings {
  list(): readonly GridWarning[];
  clear(): void;
}

/** An empty in-memory warning log. */
export function createMemoryGridWarnings(): MemoryGridWarnings {
  const warnings: GridWarning[] = [];
  return {
    warn: (warning: GridWarning): void => {
      warnings.push(warning);
    },
    list: (): readonly GridWarning[] => [...warnings],
    clear: (): void => {
      warnings.length = 0;
    },
  };
}

/** The offset of a cursor this adapter gave out (the index of the first row), or `null` for any other text. */
function cursorOffset(cursor: string, rowCount: number): number | null {
  const offset = Number(cursor);
  return /^\d+$/u.test(cursor) && offset <= rowCount ? offset : null;
}

/**
 * A read port over a local array: it pages and counts, and leaves sorting, filtering, search and grouping to the
 * client, as its capabilities say. Cursors are row offsets as text.
 */
export function createArrayGridQueryPort<TRow>(rows: readonly TRow[]): GridQueryPort<TRow> {
  return {
    capabilities: { sorting: false, filtering: false, search: false, grouping: false, totals: true },
    load: async (query: GridQuery, options: GridCallOptions): Promise<GridResult<GridPage<TRow>, GridLoadError>> => {
      if (options.signal?.aborted === true) return gridErr({ code: "aborted", message: "The load was cancelled" });
      const { pagination } = query;
      const start =
        pagination.kind === "offset"
          ? pagination.pageIndex * pagination.pageSize
          : cursorOffset(pagination.cursor ?? "0", rows.length);
      if (start === null) return gridErr({ code: "invalid-query", message: "Unknown cursor" });
      const end = start + pagination.pageSize;
      const nextCursor = pagination.kind === "cursor" && end < rows.length ? String(end) : null;
      return gridOk({ rows: rows.slice(start, end), total: rows.length, nextCursor });
    },
  };
}
