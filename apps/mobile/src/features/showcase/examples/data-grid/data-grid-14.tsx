import { DataGrid, DataGridContainer, DataGridTable, type DataGridRowMove } from "@repo/ui-native/components/data-grid";
import { DataGridRowHandle } from "@repo/ui-native/components/data-grid-parts";
import type { DataGridTableLayout } from "@repo/ui-native/lib/data-grid";
import type { SortingState } from "@tanstack/react-table";
import * as React from "react";

import { useToast } from "../../../../providers/toast";
import { COLUMN_WIDTH, EmailCell, PersonCell, usePeopleTable, type PersonColumns } from "./data-grid-sample";
import type { DataGridSamplePerson } from "./data-grid-sample-people";

const HANDLE_WIDTH = 44;
/** Unsorted: the rows come in the server's order, six of them. */
const SHOWN = 6;
const NO_SORTING: SortingState = [];

const COLUMNS: PersonColumns = [
  { id: "drag", header: "", cell: () => <DataGridRowHandle />, size: HANDLE_WIDTH, enableSorting: false },
  { accessorKey: "name", header: "Name", cell: PersonCell, size: COLUMN_WIDTH.person },
  { accessorKey: "email", header: "Email", cell: EmailCell, size: COLUMN_WIDTH.email },
];

const LAYOUT: DataGridTableLayout = { rowsDraggable: true };

/** What a move says: the row moved, and the row it went before or after (or that it stayed where it was). */
export function moveMessage(rows: readonly DataGridSamplePerson[], move: DataGridRowMove): string {
  const moved = rows.at(move.from);
  const anchor = rows.at(move.to);
  if (moved === undefined || anchor === undefined || move.from === move.to) {
    return "Nothing moved";
  }
  return `Moved ${moved.name} ${move.from < move.to ? "after" : "before"} ${anchor.name}`;
}

// A grip on each row drags it to a new place (or its move actions, for screen readers). The order is the server's: an
// app sends the move (a position field the server sorts by); this demo says what it would send.
export function DataGrid14Example(): React.JSX.Element {
  const toast = useToast();
  const grid = usePeopleTable({ columns: COLUMNS, pageSize: SHOWN, sorting: NO_SORTING });
  const rows = grid.page.rows;
  const reorder = React.useCallback(
    (move: DataGridRowMove): void => {
      toast.info("A demo: the server keeps its order.", { title: moveMessage(rows, move) });
    },
    [rows, toast],
  );
  return (
    <DataGrid table={grid.table} recordCount={SHOWN} isLoading={grid.isLoading} tableLayout={LAYOUT} onRowReorder={reorder}>
      <DataGridContainer>
        <DataGridTable />
      </DataGridContainer>
    </DataGrid>
  );
}
