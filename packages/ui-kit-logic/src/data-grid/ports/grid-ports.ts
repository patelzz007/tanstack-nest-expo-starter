// The grid's ports (hexagonal, ADR-0034): what the domain and the engine need from the outside world, as interfaces.
// Adapters implement them at the edges: memory and console adapters here, browser adapters in `@repo/ui`, the
// data-source adapter in `@repo/query`, the router adapter in each app. Nothing here knows React, the DOM, a router,
// TanStack Query or HTTP.

import type { GridPage, GridQuery, GridTreeQuery } from "@repo/contracts";

import type { GridCommandBase, GridCommandResult } from "../types/grid-command";
import type { GridResult } from "../types/grid-result";
import type { GridWarning } from "../types/grid-warning";
import type { GridQuerySnapshot, GridQueryWatch } from "./grid-read-ports";

/** Options of one read or one command: a signal that cancels it when a newer one supersedes it. */
export interface GridCallOptions {
  readonly signal?: AbortSignal;
}

/** What a read port does itself; whatever it does not, the client does on the rows it has. */
export interface GridQueryCapabilities {
  readonly sorting: boolean;
  readonly filtering: boolean;
  readonly search: boolean;
  readonly grouping: boolean;
  /** Whether a page carries the total count; when not, `GridPage.total` is `null`. */
  readonly totals: boolean;
}

/** Why a read failed. */
export interface GridLoadError {
  readonly code: "aborted" | "invalid-query" | "forbidden" | "unavailable";
  readonly message: string;
}

/**
 * The read side (CQRS): a grid query in, a page out. A port never resolves a newer query with an older answer. A port
 * over a cache may also `peek`, giving the page it already holds for a query without loading (so a server render and
 * the first client render show rows), and `watch` a query, telling of every change of its page (a background refresh,
 * an invalidation after a command). A port over tree rows reads one level a query: the top level, or the rows under the
 * query's `parentId` (#51, D3), and its pages carry each row's node (`GridPage.tree`); any other port never sees one.
 */
export interface GridQueryPort<TRow> {
  readonly capabilities: GridQueryCapabilities;
  load(query: GridTreeQuery, options: GridCallOptions): Promise<GridResult<GridPage<TRow>, GridLoadError>>;
  /**
   * The page of `query` when the port already holds it (a cache the server filled, say), or `null`. Optional. It is
   * read while rendering, so it must answer at once, fetch nothing and never throw, and give the same row objects while
   * the page is the same. A page it gives is shown without a load, on the server too, so a server-rendered table
   * carries its rows. A table that appends pages (infinite scroll) never reads it.
   */
  peek?(query: GridTreeQuery): GridPage<TRow> | null;
  /**
   * Starts reading the page of `query` into what `peek` gives, for a server render to wait for, so the first HTML
   * carries the rows. Optional. Answers the same promise while that read is on its way, and `null` when there is
   * nothing to wait for: `peek` already holds the page, or the last read of it failed (the browser tries again).
   */
  preload?(query: GridQuery): PromiseLike<void> | null;
  /** Follows `query` as its page changes; see `GridQueryWatch`. */
  watch?(query: GridQuery, listener: (snapshot: GridQuerySnapshot<TRow>) => void): GridQueryWatch<TRow>;
}

/** The write side (CQRS): a command in, how it ended out. It never returns rows; the grid reads them again. */
export interface GridCommandPort<TCommand extends GridCommandBase<string>> {
  execute(command: TCommand, options: GridCallOptions): Promise<GridCommandResult>;
}

/**
 * Where preferences and saved views are kept (answer 35). Values are serialised text, so every adapter is the same
 * few lines; the preferences track owns the versioned shape and its migrations (ADR-0035).
 */
export interface GridPreferencesStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

/** Why the clipboard could not be used. */
export interface GridClipboardError {
  readonly code: "denied" | "unavailable" | "too-large";
  readonly message: string;
}

/** The system clipboard, as text only: TSV and plain text, never HTML (answer 50). */
export interface GridClipboard {
  readText(): Promise<GridResult<string, GridClipboardError>>;
  writeText(text: string): Promise<GridResult<null, GridClipboardError>>;
}

/** The time, in epoch milliseconds. Injected so the domain never reads a global clock. */
export interface GridClock {
  now(): number;
}

/**
 * A source of new, unique ids, for saved views and the like. Injected because React Native has no `crypto.randomUUID`,
 * so the app supplies one, and so tests choose the ids.
 */
export interface GridIdGenerator {
  /** A new id, never returned before. */
  next(): string;
}

/**
 * The viewer's IANA time zone (ADR-0038). A server render and the first client render use the zone the app passed;
 * a web adapter reports the browser's own zone after mount, and `subscribe` tells the grid when it changes.
 */
export interface GridTimeZoneSource {
  current(): string;
  subscribe(listener: (timeZone: string) => void): () => void;
}

/** Where the grid's warnings go (ADR-0039). The default writes to the console; tests keep them in memory. */
export interface GridWarnings {
  warn(warning: GridWarning): void;
}
