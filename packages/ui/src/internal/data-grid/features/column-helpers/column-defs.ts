// Reading the grid's column definitions as TanStack does, without building a table: a definition's id, and whether it
// groups other columns. Column definitions are a union of shapes that do not all name `accessorKey` or `columns`, so
// both are read through a schema. A walk over nested groups stops at `GRID_COLUMN_MAX_DEPTH` levels (spec §10: bounded
// recursion); a header deeper than any table needs is left as it is.

import type { RowData } from "@tanstack/react-table";
import { z } from "zod";

import type { GridColumnDef } from "../../grid-types";

/** How many levels of nested groups a walk over the column definitions visits. */
export const GRID_COLUMN_MAX_DEPTH = 8;

/** A column definition that groups other columns. */
export type GridGroupColumnDef<TData extends RowData> = GridColumnDef<TData> & {
  readonly columns: readonly GridColumnDef<TData>[];
};

const GroupColumnSchema = z.object({ columns: z.instanceof(Array) });

/** Whether a definition groups other columns. */
export function isGridGroupColumnDef<TData extends RowData>(column: GridColumnDef<TData>): column is GridGroupColumnDef<TData> {
  return GroupColumnSchema.safeParse(column).success;
}

/** A text header, or empty for a header drawn by a function. */
const TextHeaderSchema = z.string().catch("");

const AccessorKeySchema = z.object({ accessorKey: z.union([z.string(), z.number()]) });

/**
 * A definition's column id, as TanStack derives it: its `id`, else its `accessorKey` with dots as underscores, else a
 * text header; empty when it has none (TanStack refuses such a column).
 */
export function gridColumnDefId<TData extends RowData>(column: GridColumnDef<TData>): string {
  if (column.id !== undefined) return column.id;
  const accessor = AccessorKeySchema.safeParse(column);
  if (accessor.success) return String(accessor.data.accessorKey).replaceAll(".", "_");
  return TextHeaderSchema.parse(column.header);
}
