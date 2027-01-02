import { DataTable, pagination, sorting, type GridState } from "@repo/ui/components/data-table";
import type * as React from "react";

import { getSectionId, SECTION_COLUMN_DEFS, useSectionsSource } from "./data-table-sample";

const PAGE_SIZE = 4;

/**
 * The sizes the reader can pick, and `sorting()` with a single sort column. A sort is removable by default, so the
 * third click on a header returns to the order the rows came in.
 */
const FEATURES = [sorting({ multi: false }), pagination({ pageSizes: [PAGE_SIZE, 8, 20] })];

/** Where the table starts: largest target first, on the first page of four rows. Both are ordinary state. */
const INITIAL_STATE: Partial<GridState> = {
  sorting: [{ id: "target", desc: true }],
  pagination: { kind: "offset", pageIndex: 0, pageSize: PAGE_SIZE },
};

/** The pager shows the range, the page buttons and the page size. A new sort returns to page one. */
export function DataTable12Example(): React.JSX.Element {
  const source = useSectionsSource();
  return (
    <DataTable
      source={source}
      columns={SECTION_COLUMN_DEFS}
      getRowId={getSectionId}
      aria-label="Proposal sections by target"
      features={FEATURES}
      initialState={INITIAL_STATE}
    />
  );
}
