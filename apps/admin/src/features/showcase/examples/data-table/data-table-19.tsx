import { createArrayGridQueryPort } from "@repo/ui-kit-logic";
import { DataTable, infiniteScroll, type GridQueryPort, type GridState } from "@repo/ui/components/data-table";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";
import { DOCUMENT_SECTIONS, getSectionId, SECTION_COLUMN_DEFS, type DocumentSection } from "./data-table-sample";

/** How many more rows each step reveals. */
const BATCH_SIZE = 6;

/** The scroll box; the next batch is asked for as the reader nears its end. */
const MAX_BODY_HEIGHT = 300;

/**
 * Every row is already in memory; a read port over the array hands them out a batch at a time, as cursor pages. At
 * module scope: a new port reloads the table.
 */
const SECTIONS_IN_MEMORY: GridQueryPort<DocumentSection> = createArrayGridQueryPort(DOCUMENT_SECTIONS);

/** Infinite loading: the next cursor page is appended when the reader scrolls near the end, or presses "Load more". */
const FEATURES = [infiniteScroll()];

/** The first batch: a cursor page of six rows. */
const INITIAL_STATE: Partial<GridState> = { pagination: { kind: "cursor", cursor: null, pageSize: BATCH_SIZE } };

/**
 * The table shows a batch and asks for the next one as the reader nears the end. When the port says there is no next
 * page, the table stops asking and says every row is loaded.
 */
export function DataTable19Example(): React.JSX.Element {
  return (
    <DataTableFrame title="Proposal sections" description={`${String(BATCH_SIZE)} more sections each time you near the end.`}>
      <DataTable
        source={SECTIONS_IN_MEMORY}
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
