import { DataTable } from "@repo/ui/components/legacy/data-table";
import type * as React from "react";

import { getSectionId, SECTION_COLUMNS, type DocumentSection } from "./data-table-sample";

const NO_SECTIONS: readonly DocumentSection[] = [];

export function DataTableDont1Example(): React.JSX.Element {
  return <DataTable data={NO_SECTIONS} columns={SECTION_COLUMNS} getRowId={getSectionId} />;
}
