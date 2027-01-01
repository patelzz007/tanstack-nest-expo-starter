import { DataTable, filtering, pagination, rowSelection, sorting } from "@repo/ui/components/data-table";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";
import {
  DOCUMENT_SECTIONS,
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  STATUS_FILTER_EDITOR,
} from "./data-table-sample";

/**
 * What an export covers: the ticked rows when there are any, otherwise every row the filter matches, in the current
 * sort. Checkboxes with no bulk actions only choose the rows.
 */
const FEATURES = [
  filtering({ columns: { status: STATUS_FILTER_EDITOR } }),
  sorting(),
  rowSelection({ rowLabel: (row): string => row.getValue<string>("header") }),
  // TODO(#51 wiring): exporting() — CSV, XLSX and JSON of the ticked or matching rows, file name
  // "proposal-sections", columns header, type, status, target and limit, in a dialog that shows the row count first.
  pagination({ pageSizes: SECTION_PAGE_SIZES }),
];

/** The rows an export starts from: ticked rows, or every row that matches the filter. */
export function DataTable5Example(): React.JSX.Element {
  return (
    <DataTableFrame
      title="Proposal sections"
      description="Tick rows, or filter by status, to choose what an export of the sections covers."
    >
      <DataTable
        data={DOCUMENT_SECTIONS}
        columns={SECTION_COLUMN_DEFS}
        getRowId={getSectionId}
        aria-label="Proposal sections to export"
        features={FEATURES}
        initialState={SECTION_FIRST_PAGE}
      />
    </DataTableFrame>
  );
}
