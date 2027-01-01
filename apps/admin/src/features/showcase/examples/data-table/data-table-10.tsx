import { columnOrdering, DataTable, pagination } from "@repo/ui/components/data-table";
import type * as React from "react";

import {
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  useSectionsSource,
} from "./data-table-sample";

/** `columnOrdering()` adds "Move left" and "Move right" to each header menu, and a Reorder panel to the toolbar. */
const FEATURES = [columnOrdering(), pagination({ pageSizes: SECTION_PAGE_SIZES })];

/**
 * Open a header's menu and move the column one place towards the start or the end, or open Reorder and drag the
 * columns by their handles (or move them with the arrow buttons).
 */
export function DataTable10Example(): React.JSX.Element {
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
