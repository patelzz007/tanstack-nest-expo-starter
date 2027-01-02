"use client";

// The read side of a grouped view over a server (#51, round 2): a `GridAnalyticsRequest` goes out through the
// `GridAnalyticsPort`, the groups come back. As `useGridSource` does for pages: each new request cancels the one
// before it, an older answer never shows over a newer one, the answer before stays (marked stale) while the next one
// loads, and an answer the port already holds (`peek`) is shown during render. On the server (and while hydrating) a
// port that can `preload` is waited for, so the server's HTML carries the groups and the browser does not ask again.

import type { GridAnalyticsChildren, GridAnalyticsGroupRow, GridAnalyticsRequest, GridAnalyticsResult } from "@repo/contracts";
import type { GridAnalyticsPort } from "@repo/ui-kit-logic";
import * as React from "react";

import { type GridSourceStatus, useRenderedOnServer } from "./use-grid-source";

/** What the analytics read side holds. */
export interface AnalyticsSourceResult<TRow> {
  /** The latest answer, or `null` before the first; with `stale`, the answer of an earlier request. */
  readonly answer: GridAnalyticsResult<TRow> | null;
  readonly status: GridSourceStatus;
  readonly error: string | null;
  readonly stale: boolean;
  /** Asks for the same request again. */
  retry(): void;
}

/** What the last finished load answered. */
interface Loaded<TRow> {
  /** The key of the request it answered (the attempt and the request), or `null` before any. */
  readonly request: string | null;
  readonly answer: GridAnalyticsResult<TRow> | null;
  readonly error: string | null;
}

/** The records of a page of children and of every open group in it. The contract bounds the depth. */
function childRows<TRow>(children: GridAnalyticsChildren<TRow>): readonly TRow[] {
  if (children.kind === "rows") return children.rows;
  return children.groups.flatMap((group: GridAnalyticsGroupRow<TRow>): readonly TRow[] =>
    group.children === null ? [] : childRows(group.children),
  );
}

/** Every record an answer holds, the open groups' in order; a pivot holds none. */
export function analyticsAnswerRows<TRow>(answer: GridAnalyticsResult<TRow>): readonly TRow[] {
  return answer.kind === "groups" ? childRows(answer.children) : [];
}

/** The key of one load: the attempt and the request. */
function keyOf(attempt: number, request: GridAnalyticsRequest | null): string {
  return `${String(attempt)}:${JSON.stringify(request)}`;
}

/**
 * Loads `request` through `source`, the latest request winning. With no source or no request it holds nothing and does
 * nothing. The caller keeps `request` the same object while its content is the same, so a render does not reload.
 */
export function useAnalyticsSource<TRow>(
  source: GridAnalyticsPort<TRow> | undefined,
  request: GridAnalyticsRequest | null,
): AnalyticsSourceResult<TRow> {
  const [loaded, setLoaded] = React.useState<Loaded<TRow>>({ request: null, answer: null, error: null });
  const [attempt, setAttempt] = React.useState(0);
  const serverSide = useRenderedOnServer();
  const preloading = serverSide && attempt === 0 && request !== null ? (source?.preload?.(request) ?? null) : null;
  if (preloading !== null) React.use(preloading);
  const held = attempt > 0 || request === null ? null : (source?.peek?.(request) ?? null);
  const heldKey = keyOf(attempt, request);
  // Kept as the last answer too (adjusted during render), so a newer request shows it, stale, while it loads.
  if (held !== null && (loaded.request !== heldKey || loaded.answer !== held)) {
    setLoaded({ request: heldKey, answer: held, error: null });
  }

  React.useEffect((): (() => void) | undefined => {
    if (source === undefined || request === null) return undefined;
    if (attempt === 0 && (source.peek?.(request) ?? null) !== null) return undefined;
    const controller = new AbortController();
    const asked = keyOf(attempt, request);
    void source.analyse(request, { signal: controller.signal }).then(
      (result): void => {
        if (controller.signal.aborted) return;
        setLoaded((previous: Loaded<TRow>): Loaded<TRow> =>
          result.ok
            ? { request: asked, answer: result.value, error: null }
            : { ...previous, request: asked, error: result.error.message },
        );
      },
      (): void => {
        // A port that throws still ends the load, as an error in the grid's own words.
        if (controller.signal.aborted) return;
        setLoaded((previous: Loaded<TRow>): Loaded<TRow> => ({ ...previous, request: asked, error: "" }));
      },
    );
    return (): void => controller.abort();
  }, [source, request, attempt]);

  // An answer the port says went out of date (a write changed the rows) is asked for again, the old one shown meanwhile.
  React.useEffect(
    (): (() => void) | undefined => source?.subscribe?.((): void => setAttempt((count: number): number => count + 1)),
    [source],
  );

  const retry = (): void => setAttempt((count: number): number => count + 1);
  if (held !== null) return { answer: held, status: "ready", error: null, stale: false, retry };
  const answered = loaded.request === keyOf(attempt, request);
  const idle = source === undefined || request === null;
  const pending: GridSourceStatus = loaded.request === null ? "loading" : "refreshing";
  const settled: GridSourceStatus = loaded.error === null ? "ready" : "error";
  return {
    answer: loaded.answer,
    status: idle ? "idle" : answered ? settled : pending,
    error: answered ? loaded.error : null,
    stale: !idle && !answered && loaded.answer !== null,
    retry,
  };
}
