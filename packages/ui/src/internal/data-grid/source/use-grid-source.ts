"use client";

// The read side of a server table (CQRS, ADR-0034): a grid query goes out through `GridQueryPort`, a page comes back.
// Each new query cancels the one before it, and an answer to an older query is never shown over a newer one. With
// `accumulate` (infinite loading), the page after the last one loaded is appended instead of replacing it, as long as
// the rest of the query is the same. Whether a load is in flight is derived from what was asked and what came back,
// so nothing is set while a load starts.

import type { GridQuery } from "@repo/contracts";
import type { GridQueryPort } from "@repo/ui-kit-logic";
import * as React from "react";

/** How far a server table's rows are. */
export type GridSourceStatus = "idle" | "loading" | "refreshing" | "ready" | "error";

/** What the read side holds: the rows to show and how they came. */
export interface GridSourceResult<TRow> {
  readonly rows: readonly TRow[];
  readonly status: GridSourceStatus;
  readonly error: string | null;
  readonly total: number | null;
  readonly nextCursor: string | null;
  /** Whether the rows shown belong to a query other than the one asked for, beyond its next page. */
  readonly stale: boolean;
  /** Loads the same query again. */
  retry(): void;
}

/** What the last finished load answered. */
interface Loaded<TRow> {
  /** The request it answered: the attempt and the query, or `null` before any answer. */
  readonly request: string | null;
  /** The query without its cursor, of the rows held. */
  readonly base: string | null;
  readonly rows: readonly TRow[];
  readonly total: number | null;
  readonly nextCursor: string | null;
  readonly error: string | null;
}

/** The query without its cursor: two queries with the same base are pages of one result. */
function baseOf(query: GridQuery): string {
  const { pagination } = query;
  return JSON.stringify({
    ...query,
    pagination: pagination.kind === "cursor" ? { kind: "cursor", pageSize: pagination.pageSize } : pagination,
  });
}

/** Whether `query` asks for the page right after the rows held, so its rows are appended. */
function continues<TRow>(loaded: Loaded<TRow>, query: GridQuery, base: string): boolean {
  const { pagination } = query;
  return (
    loaded.base === base && pagination.kind === "cursor" && pagination.cursor !== null && pagination.cursor === loaded.nextCursor
  );
}

/** Nothing answered yet. */
function nothingLoaded<TRow>(): Loaded<TRow> {
  return { request: null, base: null, rows: [], total: null, nextCursor: null, error: null };
}

/** The key of one request: the attempt and the query. */
function requestOf(attempt: number, query: GridQuery): string {
  return `${String(attempt)}:${JSON.stringify(query)}`;
}

/**
 * Loads `query` through `source`, latest query wins. With no source it holds nothing and does nothing. The caller keeps
 * `query` the same object while its content is the same, so a render does not reload.
 */
export function useGridSource<TRow>(
  source: GridQueryPort<TRow> | undefined,
  query: GridQuery,
  options: { readonly accumulate: boolean },
): GridSourceResult<TRow> {
  const { accumulate } = options;
  const [loaded, setLoaded] = React.useState<Loaded<TRow>>(nothingLoaded);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect((): (() => void) | undefined => {
    if (source === undefined) return undefined;
    const controller = new AbortController();
    const asked = requestOf(attempt, query);
    const askedBase = baseOf(query);
    void source.load(query, { signal: controller.signal }).then(
      (result): void => {
        if (controller.signal.aborted) return;
        setLoaded((previous: Loaded<TRow>): Loaded<TRow> => {
          if (!result.ok) return { ...previous, request: asked, error: result.error.message };
          const append = accumulate && continues(previous, query, askedBase);
          return {
            request: asked,
            base: askedBase,
            rows: append ? [...previous.rows, ...result.value.rows] : result.value.rows,
            total: result.value.total,
            nextCursor: result.value.nextCursor,
            error: null,
          };
        });
      },
      (): void => {
        // A port should return a failure as a result; one that throws (or rejects) still ends the load, as an error
        // with the grid's own words, so the table never stays "loading".
        if (controller.signal.aborted) return;
        setLoaded((previous: Loaded<TRow>): Loaded<TRow> => ({ ...previous, request: asked, error: "" }));
      },
    );
    return (): void => controller.abort();
  }, [source, query, accumulate, attempt]);

  const answered = loaded.request === requestOf(attempt, query);
  const pending = loaded.request === null ? "loading" : "refreshing";
  const settled = loaded.error === null ? "ready" : "error";
  return {
    rows: loaded.rows,
    status: source === undefined ? "idle" : answered ? settled : pending,
    error: answered ? loaded.error : null,
    total: loaded.total,
    nextCursor: loaded.nextCursor,
    stale: loaded.base !== null && loaded.base !== baseOf(query),
    retry: (): void => setAttempt((count: number): number => count + 1),
  };
}
