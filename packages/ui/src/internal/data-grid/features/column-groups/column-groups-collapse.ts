// Collapsing column groups (spec §5.4 "collapsible groups"): the engine's column transform, a pure function of the
// consumer's columns and the ids of the collapsed groups. A collapsed group keeps one leaf, its `meta.collapsedColumn`
// or else its first, with the subgroups on the way to it, so the group's header stays and can be opened again. Nested
// groups are walked to `GRID_COLUMN_MAX_DEPTH` levels and no further (spec §10: bounded recursion); a deeper group is
// left as it is.

import type { RowData } from "@tanstack/react-table";

import type { GridColumnDef } from "../../grid-types";
import { GRID_COLUMN_MAX_DEPTH, gridColumnDefId, isGridGroupColumnDef } from "../column-helpers/column-defs";

/** The first column among `columns` that is `wanted` (any leaf when `undefined`), with its groups reduced to it. */
function pathTo<TData extends RowData>(
  columns: readonly GridColumnDef<TData>[],
  wanted: string | undefined,
  depth: number,
): GridColumnDef<TData> | undefined {
  for (const column of columns) {
    if (!isGridGroupColumnDef(column)) {
      if (wanted === undefined || gridColumnDefId(column) === wanted) return column;
    } else if (depth < GRID_COLUMN_MAX_DEPTH) {
      const inner = pathTo(column.columns, wanted, depth + 1);
      if (inner !== undefined) return { ...column, columns: [inner] };
    }
  }
  return undefined;
}

/** The columns with each collapsed group, `depth` levels down, reduced to one leaf. */
function collapse<TData extends RowData>(
  columns: readonly GridColumnDef<TData>[],
  collapsed: ReadonlySet<string>,
  depth: number,
): readonly GridColumnDef<TData>[] {
  return columns.map((column: GridColumnDef<TData>): GridColumnDef<TData> => {
    if (!isGridGroupColumnDef(column) || depth >= GRID_COLUMN_MAX_DEPTH) return column;
    const children = collapse(column.columns, collapsed, depth + 1);
    const kept =
      collapsed.has(gridColumnDefId(column)) && column.meta?.collapsible !== false
        ? (pathTo(children, column.meta?.collapsedColumn, depth + 1) ?? pathTo(children, undefined, depth + 1))
        : undefined;
    return { ...column, columns: kept === undefined ? children : [kept] };
  });
}

/** The consumer's columns with the collapsed groups reduced to one leaf each. */
export function collapseGridColumnGroups<TData extends RowData>(
  columns: readonly GridColumnDef<TData>[],
  collapsedGroups: readonly string[],
): readonly GridColumnDef<TData>[] {
  return collapsedGroups.length === 0 ? columns : collapse(columns, new Set(collapsedGroups), 0);
}
