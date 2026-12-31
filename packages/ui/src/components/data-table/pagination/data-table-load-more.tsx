"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// Infinite loading's end of the table (spec §5.2, §5.11): when the reader nears the end, the next cursor page is asked
// for and appended. Near the end means a sentinel below the table entering the window (an `IntersectionObserver`)
// or, when the table scrolls in its own box, that box scrolled to within `margin` of its end. A "Load more" button
// does the same from the keyboard and wherever neither can tell, a status says "Loading more…" and then "All rows
// loaded", and each appended page is announced politely.

import { gridWarning } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import type { InfiniteScrollLabels } from "@repo/ui/internal/data-grid/features/infinite-scroll/infinite-scroll-labels";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { RowData } from "@tanstack/react-table";
import * as React from "react";

import { useFirstPageOnQueryChange } from "./use-first-page-on-query-change";

/** The props of `DataTableLoadMore`. */
export interface DataTableLoadMoreProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly labels: InfiniteScrollLabels;
  /** How close to the end, in pixels, the next page is asked for. */
  readonly margin: number;
}

/** Nothing to do when the query changes: the rows are replaced by the source. */
function keepRows(): void {}

/** The box the table scrolls in, when it has a height of its own; `null` when the window scrolls. */
function boundedViewportOf(element: HTMLElement): HTMLElement | null {
  const viewport = element
    .closest('[data-slot="data-table-root"]')
    ?.querySelector<HTMLElement>('[data-slot="data-table-viewport"]');
  return viewport === undefined || viewport === null || viewport.style.maxHeight === "" ? null : viewport;
}

/**
 * While `active`, calls `load` when `element` nears the window or its bounded box is scrolled near its end. Where
 * neither an observer nor a box exists (a server render, an old browser), it does nothing and the button remains.
 * The latest `load` is called, so a new render does not set the observer up again.
 */
function useNearEnd(element: React.RefObject<HTMLElement | null>, active: boolean, load: () => void, margin: number): void {
  const latest = React.useRef(load);
  React.useEffect((): void => {
    latest.current = load;
  });
  React.useEffect((): (() => void) | undefined => {
    const target = element.current;
    if (!active || target === null) return undefined;
    /** Asks for the next page. */
    const near = (): void => latest.current();
    const viewport = boundedViewportOf(target);
    if (viewport !== null) {
      /** Loads when the box is scrolled to within `margin` of its end. */
      const onScroll = (): void => {
        if (viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= margin) near();
      };
      viewport.addEventListener("scroll", onScroll, { passive: true });
      return (): void => viewport.removeEventListener("scroll", onScroll);
    }
    if (globalThis.IntersectionObserver === undefined) return undefined;
    const observer = new IntersectionObserver(
      (entries: readonly IntersectionObserverEntry[]): void => {
        if (entries.some((entry: IntersectionObserverEntry): boolean => entry.isIntersecting)) near();
      },
      { rootMargin: `${String(margin)}px` },
    );
    observer.observe(target);
    return (): void => observer.disconnect();
  }, [element, active, margin]);
}

/** The end of an infinitely loading table: the sentinel, the status and the "Load more" button. */
export function DataTableLoadMore<TData extends RowData>(props: DataTableLoadMoreProps<TData>): React.JSX.Element | null {
  const { view, labels, margin } = props;
  const { table, runtime } = view;
  const { state, data, update, announce, warnings } = runtime;
  const { pagination } = state;
  const { pageSize } = pagination;
  const sentinel = React.useRef<HTMLDivElement | null>(null);
  useFirstPageOnQueryChange(runtime, keepRows);

  // Pages are appended by cursor only: an offset grid is moved to its first cursor page, once, with a warning.
  const offset = pagination.kind === "offset";
  const { server } = data;
  React.useEffect((): void => {
    if (!server) {
      warnings.warn(gridWarning("invalid-option", "infiniteScroll", "Infinite loading needs a source; local rows all show."));
      return;
    }
    if (!offset) return;
    warnings.warn(
      gridWarning(
        "invalid-option",
        "infiniteScroll",
        "Infinite loading reads cursor pages; give the grid a cursor pagination. Its offset pagination was replaced.",
      ),
    );
    update("pagination", { kind: "cursor", cursor: null, pageSize }, "api");
  }, [server, offset, pageSize, update, warnings]);

  const busy = data.kind === "loading" || data.kind === "refreshing";
  const next = server && !offset && !busy ? data.nextCursor : null;
  /** Asks for the page after the rows loaded; only offered while there is one and nothing is loading. */
  const loadNext = (): void => update("pagination", { kind: "cursor", cursor: next, pageSize }, "user");
  useNearEnd(sentinel, next !== null, loadNext, margin);

  // Each appended page is announced; the first page and a fresh query are not, as the table shows them in place.
  const loaded = table.getCoreRowModel().rows.length;
  const before = React.useRef(loaded);
  const appending = pagination.kind === "cursor" && pagination.cursor !== null;
  React.useEffect((): void => {
    const added = loaded - before.current;
    before.current = loaded;
    if (appending && added > 0) announce(labels.loaded(added));
  }, [loaded, appending, announce, labels]);

  if (!server) return null;
  const more = data.nextCursor !== null;
  const status = busy && appending ? labels.loadingMore : !busy && !more && loaded > 0 ? labels.allLoaded(loaded) : "";
  return (
    <div data-slot="data-table-load-more" className="flex flex-col items-center gap-2 text-sm">
      <div ref={sentinel} aria-hidden="true" data-slot="data-table-load-more-sentinel" className="h-px w-full" />
      <p role="status" className="text-muted-foreground">
        {status}
      </p>
      {more && !offset ? (
        <Button variant="outline" size="sm" disabled={next === null} focusableWhenDisabled onClick={loadNext}>
          {busy ? <Spinner aria-hidden className="size-4" /> : null}
          {labels.loadMore}
        </Button>
      ) : null}
    </div>
  );
}
