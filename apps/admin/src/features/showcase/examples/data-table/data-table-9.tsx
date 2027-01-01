import { columnSizing, DataTable, pagination } from "@repo/ui/components/data-table";
import type * as React from "react";

import {
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  useSectionsSource,
} from "./data-table-sample";

/** `columnSizing()` puts a resize handle on each header's edge and width items in its header menu. */
const FEATURES = [columnSizing({ minWidth: 80 }), pagination({ pageSizes: SECTION_PAGE_SIZES })];

/**
 * Drag a header's edge to resize its column, or focus the edge and use the arrow keys (Shift for a bigger step). The
 * header menu auto-sizes a column, widens or narrows it, or puts it back. Each column starts at its `size`.
 */
export function DataTable9Example(): React.JSX.Element {
  const source = useSectionsSource();
  return (
    <DataTable
      source={source}
      columns={SECTION_COLUMN_DEFS}
      getRowId={getSectionId}
      aria-label="Proposal sections"
      features={FEATURES}
      initialState={SECTION_FIRST_PAGE}
    />
  );
}
