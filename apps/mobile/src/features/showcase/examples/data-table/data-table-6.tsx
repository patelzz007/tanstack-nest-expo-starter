import { DataTable } from "@repo/ui-native/components/data-table";
import type { DataTableEditedCell } from "@repo/ui-native/lib/data-table";
import * as React from "react";

import { useToast } from "../../../../providers/toast";
import { type DocumentSection, SECTION_COLUMNS, sectionId, useSectionsTable } from "./data-table-sample";

const PAGE_SIZE = 5;
const EDITABLE_COLUMNS: readonly string[] = ["header", "target", "limit", "reviewer"];

// Each edit is a command: the table sends the cell to the API (`commands`), then reads the page again, so the row
// shows what the server holds; a refusal is announced and the cell goes back. `onCellEdit` only tells the reader.
export function DataTable6Example(): React.JSX.Element {
  const toast = useToast();
  const { source, commands } = useSectionsTable();
  const handleCellEdit = React.useCallback(
    (_rowIndex: number, columnId: string, value: DataTableEditedCell, row: DocumentSection): void => {
      toast.success(`${columnId} is now “${String(value)}”`, { title: `Updated “${row.header}”` });
    },
    [toast],
  );
  return (
    <DataTable
      source={source}
      getRowId={sectionId}
      columns={SECTION_COLUMNS}
      editable
      editableColumns={EDITABLE_COLUMNS}
      commands={commands}
      onCellEdit={handleCellEdit}
      pageSize={PAGE_SIZE}
      title="Inline editing"
      description="Tap a section, target, limit or reviewer to edit it; done saves it on the server."
    />
  );
}
