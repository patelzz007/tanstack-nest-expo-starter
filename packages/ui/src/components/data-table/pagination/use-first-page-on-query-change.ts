"use client";

// A new sort order, filter or search starts the pages again (spec §5.2: "query changes must be predictable"). A local
// table's TanStack pagination already resets its page index, but a server table's page and a cursor would otherwise
// carry over to rows they do not belong to: page 5 of a filter with one page, or a cursor of the previous order.

import { firstPageOf, isFirstPage } from "@repo/ui/internal/data-grid/features/pagination/pager-model";
import type { GridRuntime } from "@repo/ui/internal/data-grid/grid-runtime";
import * as React from "react";

/** The part of the query that decides which rows there are and in what order: everything but the page. */
function queryBaseOf(runtime: GridRuntime): string {
  const { sorting, filter, search } = runtime.query;
  return JSON.stringify({ sorting, filter, search });
}

/** Opens the first page when the sort order, the filter or the search changes, and calls `onReset` then. */
export function useFirstPageOnQueryChange(runtime: GridRuntime, onReset: () => void): void {
  const base = queryBaseOf(runtime);
  const last = React.useRef(base);
  const { pagination } = runtime.state;
  const { update } = runtime;
  React.useEffect((): void => {
    if (last.current === base) return;
    last.current = base;
    onReset();
    if (!isFirstPage(pagination)) update("pagination", firstPageOf(pagination), "api");
  }, [base, pagination, update, onReset]);
}
