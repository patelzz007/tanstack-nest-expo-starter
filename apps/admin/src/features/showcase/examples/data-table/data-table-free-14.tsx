import type { TeamMemberRow } from "@repo/contracts/showcase";
import {
  DataTable,
  rowReorder,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridQueryPort,
  type GridRowMoveCommand,
  type GridState,
} from "@repo/ui/components/data-table";
import * as React from "react";

import { countryColumn, emailColumn, getMemberId, nameColumn, roleColumn, useFreeMembers } from "./data-table-free-members";
import { withRowOrder } from "./data-table-free-views";

/** The eight members the example lists: the directory's first eight, in the order the API keeps them. */
export const INITIAL_QUEUE: readonly string[] = Array.from(
  { length: 8 },
  (_, index): string => `MEM-${String(index + 1).padStart(4, "0")}`,
);

const COLUMNS: readonly DataTableColumnDef<TeamMemberRow>[] = [nameColumn, emailColumn, roleColumn, countryColumn];
/** One page of the eight, in the API's order; the person's order is applied to it. */
const INITIAL_STATE: Partial<GridState> = { pagination: { kind: "offset", pageIndex: 0, pageSize: INITIAL_QUEUE.length } };

/**
 * The ids after a move: the moved id taken out and put back before `beforeRowId`, or at the end when that is `null`.
 * A move that names an id the list does not hold leaves the list as it is.
 */
export function moveMember(ids: readonly string[], command: GridRowMoveCommand): readonly string[] {
  if (!ids.includes(command.rowId)) {
    return ids;
  }
  const rest = ids.filter((id): boolean => id !== command.rowId);
  const before = command.beforeRowId === null ? -1 : rest.indexOf(command.beforeRowId);
  return before === -1 ? [...rest, command.rowId] : [...rest.slice(0, before), command.rowId, ...rest.slice(before)];
}

/**
 * Free example 14: rows put in a new order by dragging their handle (pointer, touch or keyboard) or with their Move up
 * and Move down buttons. The API serves the eight members; the grid sends each move as a command, and the example keeps
 * the order it makes and shows the members in it.
 */
export function DataTableFree14Example(): React.JSX.Element {
  const members = useFreeMembers();
  const [order, setOrder] = React.useState<readonly string[]>(INITIAL_QUEUE);
  const [features] = React.useState((): readonly DataTableFeature[] => [
    rowReorder({
      onMove: (command: GridRowMoveCommand): void => setOrder((current): readonly string[] => moveMember(current, command)),
    }),
  ]);
  const source = React.useMemo((): GridQueryPort<TeamMemberRow> => withRowOrder(members, order, getMemberId), [members, order]);
  return (
    <DataTable
      source={source}
      columns={COLUMNS}
      getRowId={getMemberId}
      aria-label="Call rota"
      features={features}
      initialState={INITIAL_STATE}
    />
  );
}
