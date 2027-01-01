import {
  columnOrdering,
  columnPinning,
  columnSizing,
  columnVisibility,
  DataTable,
  pagination,
  savedViews,
  sorting,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";
import {
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  useSectionsSource,
} from "./data-table-sample";

/** The grid's id, unique to this table: the browser keeps its views under it. */
export const SECTIONS_VIEWS_GRID_ID = "showcase-proposal-sections";

/**
 * The View picker, then every column control, the sort and the pager. A view keeps the sort and the columns (shown,
 * moved, resized, pinned) under a name, in a versioned document in the browser's storage; the default view opens
 * with the table. At module scope: the table reads its feature list once.
 */
const FEATURES = [
  savedViews({ gridId: SECTIONS_VIEWS_GRID_ID }),
  sorting(),
  pagination({ pageSizes: SECTION_PAGE_SIZES }),
  columnVisibility(),
  columnOrdering(),
  columnSizing(),
  columnPinning(),
];

/**
 * Named views of one table. Arrange the columns and the sort, save them as a view, and pick a view to go back to it.
 * The views load once the page runs in the browser, so the server and the first render agree; the default view is then
 * applied, so a reload opens the table as that view has it.
 */
export function DataTable28Example(): React.JSX.Element {
  const source = useSectionsSource();
  return (
    <DataTableFrame
      title="Proposal sections"
      description="Hide, move, resize or pin a column, or sort one, then save it from the View menu. Mark a view as the one the table opens with, and reload the page."
    >
      <DataTable
        source={source}
        columns={SECTION_COLUMN_DEFS}
        getRowId={getSectionId}
        aria-label="Proposal sections"
        features={FEATURES}
        initialState={SECTION_FIRST_PAGE}
      />
    </DataTableFrame>
  );
}
