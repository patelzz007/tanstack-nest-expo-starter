import { DataTable, faceting, filtering, globalSearch, pagination, sorting } from "@repo/ui/components/data-table";
import type * as React from "react";

import {
  DOCUMENT_SECTIONS,
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  STATUS_FILTER_EDITOR,
  TYPE_FILTER_EDITOR,
} from "./data-table-sample";

/**
 * A search box over every column, a `select` filter that picks one status and a `multi-select` filter that picks any
 * number of section types. Beside each option, the count of rows it would show with the search and the other filter
 * as they are. The toolbar shows them in the order of the features, and of the `columns` record.
 */
const FEATURES = [
  globalSearch(),
  filtering({ columns: { status: STATUS_FILTER_EDITOR, type: TYPE_FILTER_EDITOR } }),
  faceting(),
  sorting(),
  pagination({ pageSizes: SECTION_PAGE_SIZES }),
];

/** Search and filters work together: a row shows when it matches the search and every filter. */
export function DataTable2Example(): React.JSX.Element {
  return (
    <DataTable
      data={DOCUMENT_SECTIONS}
      columns={SECTION_COLUMN_DEFS}
      getRowId={getSectionId}
      aria-label="Proposal sections"
      features={FEATURES}
      initialState={SECTION_FIRST_PAGE}
    />
  );
}
