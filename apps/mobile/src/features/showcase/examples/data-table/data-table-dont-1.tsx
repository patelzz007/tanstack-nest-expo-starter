import { DataTable } from "@repo/ui-native/components/data-table";
import * as React from "react";

import { type DocumentSection, SECTION_COLUMNS, useSectionsTable } from "./data-table-sample";

const PAGE_SIZE = 4;

/** A field many rows share, used as if it were an id. */
function sectionTypeAsId(row: DocumentSection): string {
  return row.type;
}

// Rows tracked by a field that repeats: tick one, and every row of that type is ticked with it, on every page.
export function DataTableDont1Example(): React.JSX.Element {
  const { source } = useSectionsTable();
  return <DataTable source={source} getRowId={sectionTypeAsId} columns={SECTION_COLUMNS} pageSize={PAGE_SIZE} checkbox />;
}
