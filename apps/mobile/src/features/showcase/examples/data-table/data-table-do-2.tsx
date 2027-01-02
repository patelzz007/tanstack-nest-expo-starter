import { DataTable, type DataTableColumn } from "@repo/ui-native/components/data-table";
import * as React from "react";

import { type DocumentSection, SECTION_COLUMNS, sectionId, useSectionsTable } from "./data-table-sample";

const PAGE_SIZE = 4;
const ESSENTIAL = new Set(["header", "status", "target"]);
const COLUMNS: readonly DataTableColumn<DocumentSection>[] = SECTION_COLUMNS.filter((column): boolean =>
  ESSENTIAL.has(column.id),
);

// The columns a phone reader needs, the rest a tap away (a row action, or the columns menu).
export function DataTableDo2Example(): React.JSX.Element {
  const { source } = useSectionsTable();
  return <DataTable source={source} getRowId={sectionId} columns={COLUMNS} pageSize={PAGE_SIZE} />;
}
