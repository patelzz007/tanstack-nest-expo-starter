import {
  DataTable,
  rowReorder,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridRowMoveCommand,
} from "@repo/ui/components/data-table";
import * as React from "react";

import type { TeamMemberRow } from "@/features/showcase/sample-data/data-grid";

import { countryColumn, emailColumn, FREE_MEMBERS, getMemberId, nameColumn, roleColumn } from "./data-table-free-members";

/** The eight members the example starts with, in the order they are listed. */
export const INITIAL_QUEUE: readonly TeamMemberRow[] = FREE_MEMBERS.slice(0, 8);

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [nameColumn, emailColumn, roleColumn, countryColumn];

/**
 * The rows after a move: the moved row taken out and put back before `beforeRowId`, or at the end when that is `null`.
 * A move that names a row the list does not hold leaves the list as it is.
 */
export function moveMember(rows: readonly TeamMemberRow[], command: GridRowMoveCommand): readonly TeamMemberRow[] {
  const moved = rows.find((row): boolean => row.id === command.rowId);
  if (moved === undefined) {
    return rows;
  }
  const rest = rows.filter((row): boolean => row.id !== command.rowId);
  const before = command.beforeRowId === null ? -1 : rest.findIndex((row): boolean => row.id === command.beforeRowId);
  return before === -1 ? [...rest, moved] : [...rest.slice(0, before), moved, ...rest.slice(before)];
}

/**
 * Free example 14: rows put in a new order by dragging their handle (pointer, touch or keyboard) or with their Move up
 * and Move down buttons. The grid sends each move as a command, and the example reorders its own rows.
 */
export function DataTableFree14Example(): React.JSX.Element {
  const [rows, setRows] = React.useState<readonly TeamMemberRow[]>(INITIAL_QUEUE);
  const [features] = React.useState((): readonly DataTableFeature[] => [
    rowReorder({
      onMove: (command: GridRowMoveCommand): void => setRows((current): readonly TeamMemberRow[] => moveMember(current, command)),
    }),
  ]);
  return <DataTable data={rows} columns={COLUMNS} getRowId={getMemberId} aria-label="Call rota" features={features} />;
}
