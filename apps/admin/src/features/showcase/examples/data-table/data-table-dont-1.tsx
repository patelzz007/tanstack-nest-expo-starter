import { DataTable } from "@repo/ui/components/data-table";
import type * as React from "react";

import { getSectionId, SECTION_COLUMN_DEFS, type DocumentSection } from "./data-table-sample";

const NO_SECTIONS: readonly DocumentSection[] = [];

/** An empty table with the stock "No rows": it says nothing about what to do next. */
export function DataTableDont1Example(): React.JSX.Element {
  return <DataTable data={NO_SECTIONS} columns={SECTION_COLUMN_DEFS} getRowId={getSectionId} aria-label="Proposal sections" />;
}
