import { DataTable, type DataTableEmptyState, type DataTableFilter } from "@repo/ui-native/components/data-table";
import * as React from "react";

import { SECTION_COLUMNS, sectionId, STATUS_FILTER, TYPE_FILTER, useSectionsTable } from "./data-table-sample";

const FILTERS: readonly DataTableFilter[] = [STATUS_FILTER, TYPE_FILTER];
/** Typing settles for this long before the server is asked, so each keystroke is not a request. */
const SEARCH_DEBOUNCE_MS = 200;
const PAGE_SIZE = 5;
const EMPTY: DataTableEmptyState = { title: "No sections match", description: "Clear the search or a filter to see more." };

// The API searches its searchable fields (the section and the reviewer) and counts each filter's values.
export function DataTable2Example(): React.JSX.Element {
  const { source, facets } = useSectionsTable();
  return (
    <DataTable
      source={source}
      getRowId={sectionId}
      facets={facets}
      columns={SECTION_COLUMNS}
      searchable
      searchDebounceMs={SEARCH_DEBOUNCE_MS}
      filters={FILTERS}
      pageSize={PAGE_SIZE}
      title="Document sections"
      description="Search by section or reviewer, then narrow by status and type."
      emptyState={EMPTY}
    />
  );
}
