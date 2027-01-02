import { DataTable } from "@repo/ui-native/components/data-table";
import * as React from "react";

import { SECTION_COLUMNS, sectionId, useSectionsTable } from "./data-table-sample";

const PAGE_SIZE = 4;

// Rows tracked by a unique id (`getRowId`): tick a row, sort or turn the page, and the tick stays on that row.
export function DataTableDo1Example(): React.JSX.Element {
  const { source } = useSectionsTable();
  return <DataTable source={source} getRowId={sectionId} columns={SECTION_COLUMNS} pageSize={PAGE_SIZE} checkbox />;
}
