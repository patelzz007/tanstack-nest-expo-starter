// The leaf columns as the grid's first state can know them (#51): before TanStack builds the table, a feature that
// reads state from outside (the address bar) needs each column's id, a label for its warnings, whether it sorts and
// where its empty values go. Groups are walked down to `GRID_COLUMN_MAX_DEPTH` levels, as the engine walks them.

import type { RowData } from "@tanstack/react-table";
import { z } from "zod";

import { GRID_COLUMN_MAX_DEPTH, gridColumnDefId, isGridGroupColumnDef } from "./features/column-helpers/column-defs";
import type { GridInitialColumn } from "./grid-feature";
import type { GridColumnDef } from "./grid-types";

const TextHeaderSchema = z.string();

/** One definition's leaf columns, its groups opened. */
function leavesOf<TData extends RowData>(column: GridColumnDef<TData>, depth: number): readonly GridInitialColumn[] {
  if (isGridGroupColumnDef(column)) {
    return depth >= GRID_COLUMN_MAX_DEPTH ? [] : column.columns.flatMap((child) => leavesOf(child, depth + 1));
  }
  const id = gridColumnDefId(column);
  const header = TextHeaderSchema.safeParse(column.header);
  return [
    {
      id,
      label: header.success && header.data !== "" ? header.data : id,
      sortable: column.enableSorting !== false,
      nulls: column.meta?.nulls ?? null,
    },
  ];
}

/** The leaf columns of `columns`, in order. */
export function gridInitialColumnsOf<TData extends RowData>(columns: readonly GridColumnDef<TData>[]): GridInitialColumn[] {
  return columns.flatMap((column: GridColumnDef<TData>) => leavesOf(column, 0));
}
