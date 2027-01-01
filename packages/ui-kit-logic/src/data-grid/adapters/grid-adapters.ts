// Edge adapters that need no platform: they run in the browser, on the server and on the phone. Browser adapters
// (storage, clipboard, the viewer's zone) live in `@repo/ui`; the data source over HTTP lives in `@repo/query`.

import type { GridFacetRequest, GridFacets, GridPage, GridQuery } from "@repo/contracts";

import { PLATFORM_DISPLAY_REGION } from "../../time/display-region";
import { computeGridFacets } from "../filtering/grid-facets";
import type { GridFieldCatalog } from "../filtering/grid-field";
import type {
  GridCallOptions,
  GridClock,
  GridLoadError,
  GridQueryPort,
  GridTimeZoneSource,
  GridWarnings,
} from "../ports/grid-ports";
import type { GridFacetPort, GridUrlParams, GridUrlState } from "../ports/grid-read-ports";
import { paginateGridRows, runGridQuery } from "../query/grid-query-run";
import type { GridSortOptions } from "../query/grid-sort";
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

/** Stops listening to a zone source that never calls back. */
function unsubscribeNothing(): void {
  return undefined;
}

/** The runtime's own zone source, which can be told to read the zone again. */
export interface RuntimeGridTimeZoneSource extends GridTimeZoneSource {
  /**
   * Reads the runtime's zone afresh, tells the listeners when it has moved since the last read, and returns it. A phone
   * calls it when the app comes back to the foreground, because its owner may have landed in another zone.
   */
  refresh(): string;
}

/**
 * The runtime's own zone, from `Intl`: the viewer's zone on a phone, and in a browser once the page has hydrated (a web
 * adapter reads it after mount, never on the server, where it would be the server's zone). `fallbackTimeZone` is used
 * when the runtime names none.
 *
 * Each cell reads the zone on every render, and building an `Intl.DateTimeFormat` costs far more than asking one for
 * its options, so one formatter is built on the first read and kept until `refresh` builds the next. Its
 * `resolvedOptions` is still asked on every read, so a test that stubs `Intl.DateTimeFormat.prototype.resolvedOptions`
 * changes what the source answers. Nothing reports a change of zone while a browser page runs, so `subscribe` calls
 * back only when `refresh` finds the zone moved.
 */
export function createRuntimeGridTimeZoneSource(
  fallbackTimeZone: string = PLATFORM_DISPLAY_REGION.timeZone,
): RuntimeGridTimeZoneSource {
  let format: Intl.DateTimeFormat | null = null;
  let last: string | null = null;
  const listeners = new Set<(timeZone: string) => void>();
  const read = (from: Intl.DateTimeFormat): string => {
    const zone = from.resolvedOptions().timeZone;
    last = zone === "" ? fallbackTimeZone : zone;
    return last;
  };
  return {
    current: (): string => {
      format ??= new Intl.DateTimeFormat();
      return read(format);
    },
    refresh: (): string => {
      const before = last;
      format = new Intl.DateTimeFormat();
      const next = read(format);
      if (before !== null && next !== before) {
        for (const listener of listeners) listener(next);
      }
      return next;
    },
    subscribe: (listener: (timeZone: string) => void): (() => void) => {
      listeners.add(listener);
      return (): void => {
        listeners.delete(listener);
      };
    },
  };
}

/** A zone source that always answers `timeZone`: tests, a server that knows the zone, and an app that pins one. */
export function createFixedGridTimeZoneSource(timeZone: string): GridTimeZoneSource {
  return { current: (): string => timeZone, subscribe: (): (() => void) => unsubscribeNothing };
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

/** What a local read port needs to run queries itself; without it, the port only pages. */
export interface ArrayGridQueryOptions<TRow> extends GridSortOptions {
  /** The grid's fields. With them the port filters, searches and sorts, as a server would. */
  readonly catalog?: GridFieldCatalog<TRow>;
}

/**
 * A read port over a local array. Without a catalogue it pages and counts, and leaves sorting, filtering, search and
 * grouping to the client, as its capabilities say. With one it runs the whole query (`runGridQuery`): the same
 * operators and order a server applies. Cursors are row offsets as text. Grouping is always the engine's.
 */
export function createArrayGridQueryPort<TRow>(
  rows: readonly TRow[],
  options: ArrayGridQueryOptions<TRow> = {},
): GridQueryPort<TRow> {
  const { catalog } = options;
  const runs = catalog !== undefined;
  return {
    capabilities: { sorting: runs, filtering: runs, search: runs, grouping: false, totals: true },
    load: async (query: GridQuery, call: GridCallOptions): Promise<GridResult<GridPage<TRow>, GridLoadError>> => {
      if (call.signal?.aborted === true) return gridErr({ code: "aborted", message: "The load was cancelled" });
      return catalog === undefined ? paginateGridRows(rows, query.pagination) : runGridQuery(rows, query, catalog, options);
    },
  };
}

/** A facet port over a local array: the facets a server would give, computed from the rows (`computeGridFacets`). */
export function createArrayGridFacetPort<TRow>(
  rows: readonly TRow[],
  catalog: GridFieldCatalog<TRow>,
  warnings: GridWarnings,
): GridFacetPort {
  return {
    facets: async (request: GridFacetRequest, call: GridCallOptions): Promise<GridResult<GridFacets, GridLoadError>> => {
      if (call.signal?.aborted === true) return gridErr({ code: "aborted", message: "The facets were cancelled" });
      return gridOk(computeGridFacets(rows, request, catalog, warnings));
    },
  };
}

/** An address bar in memory, for a grid without a router (a story, a test) and as the reference adapter. */
export interface MemoryGridUrlState extends GridUrlState {
  /** Every write, in order: what a Back button would step through, with the replaced entries gone. */
  readonly history: () => readonly GridUrlParams[];
  /** Moves to an earlier entry, as Back does. */
  back(): void;
}

/** A memory address bar holding `names` (the grid's own parameters), starting at `initial`. */
export function createMemoryGridUrlState(names: readonly string[], initial: GridUrlParams = new Map()): MemoryGridUrlState {
  const owned = new Set(names);
  const pick = (params: GridUrlParams): GridUrlParams => new Map([...params].filter(([name]): boolean => owned.has(name)));
  let current = pick(initial);
  const earlier: GridUrlParams[] = [];
  const listeners = new Set<(params: GridUrlParams) => void>();
  const read = (): GridUrlParams => current;
  const tell = (): void => {
    for (const listener of listeners) listener(read());
  };
  return {
    read,
    write: (params: GridUrlParams, options: { readonly replace: boolean }): void => {
      if (!options.replace) earlier.push(current);
      current = pick(params);
      tell();
    },
    subscribe: (listener: (params: GridUrlParams) => void): (() => void) => {
      listeners.add(listener);
      return (): void => {
        listeners.delete(listener);
      };
    },
    history: (): readonly GridUrlParams[] => [...earlier, current],
    back: (): void => {
      const previous = earlier.pop();
      if (previous === undefined) return;
      current = previous;
      tell();
    },
  };
}
