import { DataTable, type DataTableColumn } from "@repo/ui-native/components/data-table";
import * as React from "react";

import { type DocumentSection, SECTION_COLUMNS, sectionId, useSectionsTable } from "./data-table-sample";

const PAGE_SIZE = 4;
const COLUMNS: readonly DataTableColumn<DocumentSection>[] = [
  ...SECTION_COLUMNS,
  { id: "id", header: "Section id", value: (row: DocumentSection): number => row.id },
  {
    id: "summary",
    header: "Summary",
    width: "lg",
    value: (row: DocumentSection): string => `${row.type} section by ${row.reviewer}`,
  },
];

// Every field as a column: the reader scrolls sideways and loses which row they are on.
export function DataTableDont2Example(): React.JSX.Element {
  const { source } = useSectionsTable();
  return <DataTable source={source} getRowId={sectionId} columns={COLUMNS} pageSize={PAGE_SIZE} />;
}
