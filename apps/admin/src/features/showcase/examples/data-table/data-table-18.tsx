import { DataTable, filtering, globalSearch, pagination, sorting } from "@repo/ui/components/data-table";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";
import {
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  STATUS_FILTER_EDITOR,
  TYPE_FILTER_EDITOR,
  useSectionsSource,
} from "./data-table-sample";

/** A search, two filters, sorting and a pager; with a `source`, each one changes the query, not the rows. */
const FEATURES = [
  globalSearch(),
  filtering({ columns: { status: STATUS_FILTER_EDITOR, type: TYPE_FILTER_EDITOR } }),
  sorting(),
  pagination({ pageSizes: SECTION_PAGE_SIZES }),
];

/**
 * A server table holds one page. The page, its size, the sort, the filters and the search make one `GridQuery`, which
 * the table sends through its read port whenever one of them changes; an answer to an older query is never shown over
 * a newer one. The API answers it: `QUERY /showcase-datasets/document-sections`.
 */
export function DataTable18Example(): React.JSX.Element {
  const source = useSectionsSource();
  return (
    <DataTableFrame title="Proposal sections" description="Each page is asked for from the API.">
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
