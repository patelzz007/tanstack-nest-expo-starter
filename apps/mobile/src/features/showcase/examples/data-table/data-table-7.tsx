import { DataTable } from "@repo/ui-native/components/data-table";
import * as React from "react";

import { useToast } from "../../../../providers/toast";
import { type DocumentSection, SECTION_COLUMNS, sectionId, useSectionsTable } from "./data-table-sample";

const PAGE_SIZE = 8;

/** What a move says: the row moved, and the row it went before or after. */
export function reorderMessage(visible: readonly DocumentSection[], from: number, to: number): string | null {
  const moved = visible.at(from);
  const anchor = visible.at(to);
  if (moved === undefined || anchor === undefined || from === to) {
    return null;
  }
  return `“${moved.header}” ${from < to ? "after" : "before"} “${anchor.header}”`;
}

/** Says a move through `say`, as the title of a notice; a move to the same place says nothing. */
export function sayReorder(say: (title: string) => void, visible: readonly DocumentSection[], from: number, to: number): void {
  const message = reorderMessage(visible, from, to);
  if (message !== null) {
    say(`Moved ${message}`);
  }
}

// The order is the server's: the table reports the move on the rows it shows, and an app sends it (a position field
// the server sorts by). This demo only says what would be sent, so the row goes back to the server's order.
export function DataTable7Example(): React.JSX.Element {
  const toast = useToast();
  const { source } = useSectionsTable();
  const handleRowReorder = React.useCallback(
    (fromIndex: number, toIndex: number, visibleRows: DocumentSection[]): void => {
      sayReorder(
        (title: string): void => {
          toast.info("A demo: the server keeps its order.", { title });
        },
        visibleRows,
        fromIndex,
        toIndex,
      );
    },
    [toast],
  );
  return (
    <DataTable
      source={source}
      getRowId={sectionId}
      columns={SECTION_COLUMNS}
      draggable
      onRowReorder={handleRowReorder}
      pageSize={PAGE_SIZE}
      title="Drag to reorder"
      description="Drag a row by its grip; a screen reader moves it with the grip's actions."
    />
  );
}
