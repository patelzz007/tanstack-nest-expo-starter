import { DataTable, infiniteScroll, type GridState } from "@repo/ui/components/data-table";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";
import { getSectionId, SECTION_COLUMN_DEFS, useSectionsSource } from "./data-table-sample";

/** Rows per request. */
const BATCH_SIZE = 6;

const MAX_BODY_HEIGHT = 300;

/** Infinite loading of cursor pages, asked for only once the reader reaches the very end of the rows. */
const FEATURES = [infiniteScroll({ margin: 0 })];

/** The first request: the first cursor page of a batch. */
const INITIAL_STATE: Partial<GridState> = { pagination: { kind: "cursor", cursor: null, pageSize: BATCH_SIZE } };

/**
 * The rows arrive from the API a batch at a time: the table asks for the next when the reader reaches the end (or
 * presses "Load more"), shows a loading line there while the request is out, and does not ask again until it settles.
 */
export function DataTable20Example(): React.JSX.Element {
  const source = useSectionsSource();
  return (
    <DataTableFrame title="Proposal sections" description="Fetched from the API a batch at a time as you reach the end.">
      <DataTable
        source={source}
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
