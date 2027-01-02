import { MobileSectionRowSchema } from "@repo/contracts/showcase/mobile";
import { DataTable, type DataTableFilter } from "@repo/ui-native/components/data-table";
import * as React from "react";

import { useShowcaseTable } from "../showcase-table-source";
import { SECTION_COLUMNS, sectionId, STATUS_FILTER } from "./data-table-sample";

const PAGE_SIZE = 20;
const FILTERS: readonly DataTableFilter[] = [STATUS_FILTER];

// One list that grows: each "Load more" asks the API for the page after the last, by its cursor. A sort, a filter or
// a search starts the list again from its first page.
export function DataTable13Example(): React.JSX.Element {
  const { source, facets } = useShowcaseTable("mobile-many-sections", MobileSectionRowSchema);
  return (
    <DataTable
      source={source}
      getRowId={sectionId}
      facets={facets}
      columns={SECTION_COLUMNS}
      filters={FILTERS}
      searchable
      paging="infinite"
      pageSize={PAGE_SIZE}
      title="A list that grows"
      description="Twenty rows at a time from the server; scroll to the end or press Load more for the next."
    />
  );
}
