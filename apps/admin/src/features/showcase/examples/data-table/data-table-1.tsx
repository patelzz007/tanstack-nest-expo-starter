import { DataTable, pagination, sorting } from "@repo/ui/components/data-table";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";
import {
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  useSectionsSource,
} from "./data-table-sample";

/** Sorting by a header and a pager. At module scope: the table reads its feature list once, on its first render. */
const FEATURES = [sorting(), pagination({ pageSizes: SECTION_PAGE_SIZES })];

/**
 * The three props every table needs (`data`, `columns`, `getRowId`), a name, and two features: click a header to sort,
 * and page through the sections five at a time.
 */
export function DataTable1Example(): React.JSX.Element {
  const source = useSectionsSource();
  return (
    <DataTableFrame title="Proposal sections" description="Every section of the proposal, with its page budget and reviewer.">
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
