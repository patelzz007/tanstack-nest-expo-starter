import { DataTable, infiniteScroll, type GridState } from "@repo/ui/components/data-table";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";
import { getSectionId, SECTION_COLUMN_DEFS, useSectionsSource } from "./data-table-sample";

/** How many more rows each step reveals. */
const BATCH_SIZE = 6;

/** The scroll box; the next batch is asked for as the reader nears its end. */
const MAX_BODY_HEIGHT = 300;

/** Infinite loading: the next cursor page is appended when the reader scrolls near the end, or presses "Load more". */
const FEATURES = [infiniteScroll()];

/** The first batch: a cursor page of six rows. */
const INITIAL_STATE: Partial<GridState> = { pagination: { kind: "cursor", cursor: null, pageSize: BATCH_SIZE } };

/**
 * The table shows a batch and asks the API for the next one as the reader nears the end: each answer holds a batch
 * and the cursor of the next. When the API says there is no next page, the table stops asking and says every row is
 * loaded.
 */
export function DataTable19Example(): React.JSX.Element {
  const source = useSectionsSource();
  return (
    <DataTableFrame title="Proposal sections" description={`${String(BATCH_SIZE)} more sections each time you near the end.`}>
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
