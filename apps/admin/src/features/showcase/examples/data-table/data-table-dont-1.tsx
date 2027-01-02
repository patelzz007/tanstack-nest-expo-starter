import { DataTable } from "@repo/ui/components/data-table";
import type * as React from "react";

import { getSectionId, SECTION_COLUMN_DEFS, useSectionsSource, NO_SECTIONS_DATASET, EVERY_SECTION } from "./data-table-sample";

/** An empty table with the stock "No rows": it says nothing about what to do next. */
export function DataTableDont1Example(): React.JSX.Element {
  const source = useSectionsSource(NO_SECTIONS_DATASET);
  return (
    <DataTable
      source={source}
      initialState={EVERY_SECTION}
      columns={SECTION_COLUMN_DEFS}
      getRowId={getSectionId}
      aria-label="Proposal sections"
    />
  );
}
