import { DataTable, exporting, filtering, pagination, rowSelection, sorting } from "@repo/ui/components/data-table";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";
import {
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  STATUS_FILTER_EDITOR,
  useSectionsSource,
} from "./data-table-sample";

/**
 * What an export covers: the ticked rows, or the page the filter and the sort show. The Export menu offers CSV, XLSX
 * and JSON; its dialog counts the rows of each choice before anything is written, and the file is downloaded as
 * `proposal-sections`. Checkboxes with no bulk actions only choose the rows.
 */
const FEATURES = [
  filtering({ columns: { status: STATUS_FILTER_EDITOR } }),
  sorting(),
  rowSelection({ rowLabel: (row): string => row.getValue<string>("header") }),
  // TODO(#51 follow-up): a local table's export offers this page and the ticked rows; "every matching row" needs a
  // `serverExport`, which answers with a file only, so the matching rows past this page cannot be chosen here. And an
  // export hint cannot leave a shown column out, so Reviewer is in the file beside the five the old example wrote.
  exporting({ formats: ["csv", "xlsx", "json"], title: "proposal-sections" }),
  pagination({ pageSizes: SECTION_PAGE_SIZES }),
];

/** The rows an export starts from: the ticked rows, or the page the filter leaves. */
export function DataTable5Example(): React.JSX.Element {
  const source = useSectionsSource();
  return (
    <DataTableFrame
      title="Proposal sections"
      description="Tick rows, or filter by status, then choose Export to take the sections away as CSV, XLSX or JSON."
    >
      <DataTable
        source={source}
        columns={SECTION_COLUMN_DEFS}
        getRowId={getSectionId}
        aria-label="Proposal sections to export"
        features={FEATURES}
        initialState={SECTION_FIRST_PAGE}
      />
    </DataTableFrame>
  );
}
