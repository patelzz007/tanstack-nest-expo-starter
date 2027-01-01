import { columnPinning, columnVisibility, DataTable, pagination } from "@repo/ui/components/data-table";
import type * as React from "react";

import {
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  useSectionsSource,
} from "./data-table-sample";

/**
 * `columnVisibility()` adds the Columns menu to the toolbar and "Hide column" to each header menu; `columnPinning()`
 * adds "Pin to start" and "Pin to end". At module scope: the table reads its feature list once.
 */
const FEATURES = [columnVisibility(), columnPinning(), pagination({ pageSizes: SECTION_PAGE_SIZES })];

/**
 * Hide columns from the Columns menu, and pin one from its header menu so it stays in view while the rest scroll
 * sideways. The Section column sets `enableHiding: false`, so it can never be hidden.
 */
export function DataTable8Example(): React.JSX.Element {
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
