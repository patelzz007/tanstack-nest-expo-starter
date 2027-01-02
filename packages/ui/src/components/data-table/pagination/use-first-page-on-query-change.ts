"use client";

// A new sort order, filter or search starts the pages again (spec §5.2: "query changes must be predictable"). The
// engine opens the first page in the same update as the change (useGrid's follow rule), so the next query already
// asks for it; this hook tells the pager and the infinite loader, so they forget the pages of the old query (the
// cursor history, the rows loaded so far).

import type { GridRuntime } from "@repo/ui/internal/data-grid/grid-runtime";
import * as React from "react";

/** The part of the query that decides which rows there are and in what order: everything but the page. */
function queryBaseOf(runtime: GridRuntime): string {
  const { sorting, filter, search } = runtime.query;
  return JSON.stringify({ sorting, filter, search });
}

/** Calls `onReset` when the sort order, the filter or the search changes, which opens the first page. */
export function useFirstPageOnQueryChange(runtime: GridRuntime, onReset: () => void): void {
  const base = queryBaseOf(runtime);
  const last = React.useRef(base);
  React.useEffect((): void => {
    if (last.current === base) return;
    last.current = base;
    onReset();
  }, [base, onReset]);
}
