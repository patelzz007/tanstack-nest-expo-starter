import { DataTable, infiniteScroll, type GridQueryPort, type GridState } from "@repo/ui/components/data-table";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";
import { DOCUMENT_SECTIONS, getSectionId, SECTION_COLUMN_DEFS, type DocumentSection } from "./data-table-sample";

/** Rows per request, and how long the pretend server takes to answer one. */
const BATCH_SIZE = 6;
const LATENCY_MS = 600;

const MAX_BODY_HEIGHT = 300;

/** One batch, the way a cursor endpoint answers: the rows after `loadedCount`. */
export function fetchSectionBatch(loadedCount: number): readonly DocumentSection[] {
  return DOCUMENT_SECTIONS.slice(loadedCount, loadedCount + BATCH_SIZE);
}

/** How many rows a cursor says are already loaded: the cursor is that count as text, and no cursor is the start. */
function loadedCountOf(cursor: string | null): number {
  const count = Number(cursor ?? "0");
  return Number.isInteger(count) && count >= 0 ? count : 0;
}

/** Waits as a request over the network would, and stops waiting when the grid cancels the request. */
function networkDelay(signal: AbortSignal | undefined): Promise<void> {
  return new Promise<void>((resolve): void => {
    const timer = setTimeout(resolve, LATENCY_MS);
    signal?.addEventListener("abort", (): void => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/**
 * A cursor endpoint over the network: each answer holds a batch and the cursor of the next, or `null` on the last.
 * The table shows "Loading more…" while a request is out and does not ask again until it settles. An app makes this
 * port from its endpoint with `@repo/query`'s `createGridQueryAdapter`; the showcase has no API, so it pretends.
 */
export const SECTION_BATCHES: GridQueryPort<DocumentSection> = {
  capabilities: { sorting: false, filtering: false, search: false, grouping: false, totals: true },
  load: async (query, { signal }) => {
    await networkDelay(signal);
    const loaded = loadedCountOf(query.pagination.kind === "cursor" ? query.pagination.cursor : null);
    const rows = fetchSectionBatch(loaded);
    const next = loaded + rows.length;
    return {
      ok: true,
      value: { rows, total: DOCUMENT_SECTIONS.length, nextCursor: next < DOCUMENT_SECTIONS.length ? String(next) : null },
    };
  },
};

/** Infinite loading of cursor pages. */
const FEATURES = [infiniteScroll()];

/** The first request: the first cursor page of a batch. */
const INITIAL_STATE: Partial<GridState> = { pagination: { kind: "cursor", cursor: null, pageSize: BATCH_SIZE } };

/** The rows arrive from a server a batch at a time, with a loading line at the end while a request is out. */
export function DataTable20Example(): React.JSX.Element {
  return (
    <DataTableFrame title="Proposal sections" description="Fetched a batch at a time from a pretend server.">
      <DataTable
        source={SECTION_BATCHES}
        columns={SECTION_COLUMN_DEFS}
        getRowId={getSectionId}
        aria-label="Proposal sections"
        features={FEATURES}
        maxHeight={MAX_BODY_HEIGHT}
        initialState={INITIAL_STATE}
      />
    </DataTableFrame>
  );
}
