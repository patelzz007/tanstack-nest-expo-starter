import { MobilePersonRowSchema } from "@repo/contracts/showcase/mobile";
import { DataGrid, DataGridContainer, DataGridTable, type DataGridRowMove } from "@repo/ui-native/components/data-grid";
import { DataGridRowHandle } from "@repo/ui-native/components/data-grid-parts";
import type { DataGridTableLayout } from "@repo/ui-native/lib/data-grid";
import type { SortingState } from "@tanstack/react-table";
import * as React from "react";

import { useToast } from "../../../../providers/toast";
import { type ShowcaseRowWrite, useShowcaseDatasetSource, useShowcaseWrite } from "../../application/showcase-datasets";
import { COLUMN_WIDTH, EmailCell, PersonCell, useServerGrid, type PersonColumns } from "./data-grid-sample";
import { type DataGridSamplePerson, getDataGridSamplePersonId } from "./data-grid-sample-people";

const HANDLE_WIDTH = 44;
/** The six people of their own dataset, in its manual order. */
const SHOWN = 6;
/** The people in their own copy (`mobile-people-order`), so a move here leaves the other examples' rows as they are. */
const ORDERED_DATASET = "mobile-people-order";
/** Sorted by the place the API keeps for each row, which only a move changes. */
const IN_ORDER: SortingState = [{ id: "order", desc: false }];

const COLUMNS: PersonColumns = [
  { id: "drag", header: "", cell: () => <DataGridRowHandle />, size: HANDLE_WIDTH, enableSorting: false },
  { accessorKey: "name", header: "Name", cell: PersonCell, size: COLUMN_WIDTH.person },
  { accessorKey: "email", header: "Email", cell: EmailCell, size: COLUMN_WIDTH.email },
];

const LAYOUT: DataGridTableLayout = { rowsDraggable: true };

/**
 * Where a move puts its row in the API's order: before the row now at `to` when it goes up, before the row after it
 * when it goes down (`null`, last, past the end). `null` when nothing moves.
 */
export function moveTarget(
  rows: readonly DataGridSamplePerson[],
  move: DataGridRowMove,
): { readonly rowId: string; readonly beforeRowId: string | null } | null {
  const moved = rows.at(move.from);
  if (moved === undefined || move.to < 0 || move.to >= rows.length || move.from === move.to) {
    return null;
  }
  const before = move.from < move.to ? rows.at(move.to + 1) : rows.at(move.to);
  return { rowId: moved.id, beforeRowId: before?.id ?? null };
}

/** The API's move command for a move of the grid's rows: none when nothing moves. */
export function moveWrites(rows: readonly DataGridSamplePerson[], move: DataGridRowMove): readonly ShowcaseRowWrite[] {
  const target = moveTarget(rows, move);
  return target === null ? [] : [{ kind: "move", datasetId: ORDERED_DATASET, ...target, version: null }];
}

/** What a move says: the row moved, and the row it went before or after (or that it stayed where it was). */
export function moveMessage(rows: readonly DataGridSamplePerson[], move: DataGridRowMove): string {
  const moved = rows.at(move.from);
  const anchor = rows.at(move.to);
  if (moved === undefined || anchor === undefined || move.from === move.to) {
    return "Nothing moved";
  }
  return `Moved ${moved.name} ${move.from < move.to ? "after" : "before"} ${anchor.name}`;
}

// A grip on each row drags it to a new place (or its move actions, for screen readers). The order is the server's: the
// move is the API's move command, which numbers every place again, and the grid reads the rows in their new order.
export function DataGrid14Example(): React.JSX.Element {
  const toast = useToast();
  const write = useShowcaseWrite();
  const source = useShowcaseDatasetSource(ORDERED_DATASET, MobilePersonRowSchema);
  const grid = useServerGrid({
    source,
    columns: COLUMNS,
    getRowId: getDataGridSamplePersonId,
    pageSize: SHOWN,
    sorting: IN_ORDER,
  });
  const rows = grid.page.rows;
  const reorder = React.useCallback(
    (move: DataGridRowMove): void => {
      const title = moveMessage(rows, move);
      void write(moveWrites(rows, move)).then((result): void => {
        if (result.kind === "applied") {
          toast.success(title);
        } else {
          toast.error(result.reason, { title: "The row was not moved" });
        }
      });
    },
    [rows, toast, write],
  );
  return (
    <DataGrid table={grid.table} recordCount={SHOWN} isLoading={grid.isLoading} tableLayout={LAYOUT} onRowReorder={reorder}>
      <DataGridContainer>
        <DataGridTable />
      </DataGridContainer>
    </DataGrid>
  );
}
