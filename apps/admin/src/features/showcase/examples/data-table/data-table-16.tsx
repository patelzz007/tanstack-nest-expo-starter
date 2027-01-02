import { DataTable, infiniteScroll, sorting, virtualization, type GridState } from "@repo/ui/components/data-table";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";
import { getSectionId, SECTION_COLUMN_DEFS, useSectionsSource } from "./data-table-sample";

/** The API's dataset of the twenty sections repeated 250 times: 5,000 rows. */
const COPIES_DATASET = "section-copies";
const COPY_COUNT = 5000;
/** Rows per request: the table asks for the next batch as the reader scrolls near the end of what it holds. */
const BATCH_SIZE = 200;

/** Only the rows in view are mounted, so the body needs a height to scroll in; the header sticks to its top. */
const MAX_BODY_HEIGHT = 420;

/** Sorting, and a row window. At module scope: the table reads its feature list once, on its first render. */
const FEATURES = [sorting(), infiniteScroll(), virtualization()];

/** Compact rows, so more of the 5,000 fit on screen, read a batch at a time. */
const INITIAL_STATE: Partial<GridState> = {
  density: "compact",
  pagination: { kind: "cursor", cursor: null, pageSize: BATCH_SIZE },
};

/**
 * Scroll the body: the API sorts all 5,000 rows and sends them a batch at a time, and the page only ever holds the ones
 * on screen.
 */
export function DataTable16Example(): React.JSX.Element {
  const source = useSectionsSource(COPIES_DATASET);
  return (
    <DataTableFrame
      title="Proposal sections"
      description={`${COPY_COUNT.toLocaleString("en-MY")} rows, drawn a screenful at a time.`}
    >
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
