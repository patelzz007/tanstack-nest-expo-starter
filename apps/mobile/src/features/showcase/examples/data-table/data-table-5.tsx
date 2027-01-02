import type { DataTableCheckboxConfig } from "@repo/ui-kit-logic";
import { DataTable } from "@repo/ui-native/components/data-table";
import type { LucideIcon } from "@repo/ui-native/components/icon";
import * as React from "react";

import { type DocumentSection, SECTION_COLUMNS, sectionId, useSectionsTable } from "./data-table-sample";

const PAGE_SIZE = 5;

/** Export the ticked rows, or every matching row when none is ticked, as CSV or JSON, leaving the reviewer out. */
const CHECKBOX: DataTableCheckboxConfig<DocumentSection, LucideIcon> = {
  export: ["csv", "json"],
  exportFilename: "document-sections",
  exportableColumns: ["header", "type", "status", "target", "limit"],
};

// With nothing ticked the API writes the CSV of every matching row (JSON is read from it page by page); the table
// hands the file to the system share sheet, and an app can pass its own `exporter` (save to Files, email).
export function DataTable5Example(): React.JSX.Element {
  const { source, serverExport } = useSectionsTable();
  return (
    <DataTable
      source={source}
      getRowId={sectionId}
      serverExport={serverExport}
      columns={SECTION_COLUMNS}
      checkbox={CHECKBOX}
      pageSize={PAGE_SIZE}
      title="Export"
      description="Share the ticked rows, or every matching one, as CSV or JSON."
    />
  );
}
