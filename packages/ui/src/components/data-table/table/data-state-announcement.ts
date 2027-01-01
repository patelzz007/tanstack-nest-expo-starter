"use client";

// What the grid says about its rows' state (#51, plan 12.3; spec §11.6), once each, through its one polite live
// region: that the first rows are loading, that a load failed, and that a load found no rows. The visible messages in
// the body and above it carry no live role of their own, so nothing is said twice. What a feature says itself is left
// to it: a search or a filter says how many rows match (none included), and a refresh after a command or a new page
// stays quiet (the table is aria-busy, and the note shows), so it never talks over the command's own result.

import { gridErrorMessage, type GridDataStatus, type GridLabels } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridState } from "@repo/ui/internal/data-grid/grid-state";
import * as React from "react";

/** What to say about the rows' state, or `null` when there is nothing to say (the rows are there, or local). */
export function dataStateMessage(data: GridDataStatus, rowCount: number, labels: GridLabels, state: GridState): string | null {
  switch (data.kind) {
    case "loading":
      return labels.loading;
    case "error":
      return gridErrorMessage(data, labels);
    case "ready": {
      if (rowCount > 0) return null;
      const narrowed = state.globalFilter.trim() !== "" || state.columnFilters.length > 0;
      return narrowed ? null : labels.empty;
    }
    case "refreshing":
    case "local":
      return null;
  }
}

/** The polite region's two moves: say a message, and take back one that no longer holds if it is still showing. */
export interface DataStateAnnouncer {
  readonly announce: (message: string) => void;
  readonly withdraw: (message: string) => void;
}

/**
 * Says `message` each time it becomes a new one, never twice in a row, and takes the last one back once it no longer
 * holds ("Loading rows" after the rows came), so the region never keeps stale words for a reader to find.
 */
export function useDataStateAnnouncement(message: string | null, announcer: DataStateAnnouncer): void {
  const { announce, withdraw } = announcer;
  const last = React.useRef<string | null>(null);
  React.useEffect((): void => {
    const previous = last.current;
    if (message === previous) return;
    last.current = message;
    if (previous !== null) withdraw(previous);
    if (message !== null) announce(message);
  }, [message, announce, withdraw]);
}
