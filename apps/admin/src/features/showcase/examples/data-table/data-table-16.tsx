import { DataTable, sorting, virtualization, type GridState } from "@repo/ui/components/data-table";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";
import { DOCUMENT_SECTIONS, getSectionId, SECTION_COLUMN_DEFS, type DocumentSection } from "./data-table-sample";

/** How many times the sample is repeated: 20 sections x 250 = 5,000 rows. */
const REPEAT_COUNT = 250;

const MANY_SECTIONS: readonly DocumentSection[] = Array.from({ length: REPEAT_COUNT }, (_repeat, repeat) =>
  DOCUMENT_SECTIONS.map((section): DocumentSection => ({
    ...section,
    id: `${section.id}-${String(repeat)}`,
    header: `${section.header} ${String(repeat + 1)}`,
  })),
).flat();

/** Only the rows in view are mounted, so the body needs a height to scroll in; the header sticks to its top. */
const MAX_BODY_HEIGHT = 420;

/** Sorting, and a row window. At module scope: the table reads its feature list once, on its first render. */
const FEATURES = [sorting(), virtualization()];

/** Compact rows, so more of the 5,000 fit on screen. */
const INITIAL_STATE: Partial<GridState> = { density: "compact" };

/** Scroll the body: sorting still orders all 5,000 rows, but the page only ever holds the ones on screen. */
export function DataTable16Example(): React.JSX.Element {
  return (
    <DataTableFrame
      title="Proposal sections"
      description={`${MANY_SECTIONS.length.toLocaleString("en-MY")} rows, drawn a screenful at a time.`}
    >
      <DataTable
        data={MANY_SECTIONS}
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
