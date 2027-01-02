import { DataTable } from "@repo/ui-native/components/data-table";
import * as React from "react";

import { SECTION_COLUMNS, sectionId, useSectionsTable } from "./data-table-sample";

const PAGE_SIZE = 5;
const PAGE_SIZE_OPTIONS: readonly number[] = [5, 10, 20];

// Each page and each sort is a query: the API sorts every matching row and sends only the page.
export function DataTable9Example(): React.JSX.Element {
  const { source } = useSectionsTable();
  return (
    <DataTable
      source={source}
      getRowId={sectionId}
      columns={SECTION_COLUMNS}
      pageSize={PAGE_SIZE}
      pageSizeOptions={PAGE_SIZE_OPTIONS}
      sortCycle="asc-desc-none"
      title="Pagination and sorting"
      description="Tap a header to sort ascending, descending, then back to the server's order; pick how many rows a page shows."
    />
  );
}
