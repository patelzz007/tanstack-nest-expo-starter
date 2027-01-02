"use no memo";
// ADR-0037: this module reads TanStack's row objects, which change in place.

// A cell's context with an optimistic write over its value (spec §5.7). While a save is on its way, or before the rows
// come back with it, the cell shows the value written, through the column's own renderer. A renderer reads its value
// from the context (`getValue`, `renderValue`) or from the row (`row.getValue`, as the registry's `analyticsCell`
// does), so both answer the written value for this column, and everything else reads through to TanStack's objects.

import type { GridEditValue } from "@repo/ui-kit-logic";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { CellContext, CellData, Row, RowData } from "@tanstack/react-table";

/** The names a renderer reads a cell's value by. */
const VALUE_READERS: ReadonlySet<string | symbol> = new Set(["getValue", "renderValue"]);

/** `row`, with `columnId`'s value read as `shown`. */
function rowShowing<TData extends RowData>(
  row: Row<GridTableFeatures, TData>,
  columnId: string,
  shown: GridEditValue,
): Row<GridTableFeatures, TData> {
  /** The row's value of `id`: `shown` for this column, the row's own for the rest. */
  const read = (id: string): CellData => (id === columnId ? shown : row.getValue<CellData>(id));
  return new Proxy(row, {
    get: (target, property, receiver) => (property === "getValue" ? read : Reflect.get(target, property, receiver)),
  });
}

/** `context`, with the cell's value (in the context and in its row) read as `shown`. */
export function contextShowing<TData extends RowData>(
  context: CellContext<GridTableFeatures, TData, CellData>,
  shown: GridEditValue,
): CellContext<GridTableFeatures, TData, CellData> {
  const row = rowShowing(context.row, context.column.id, shown);
  /** The cell's value. */
  const value = (): CellData => shown;
  // A copy: React freezes the props an element was made with, and a proxy of a frozen object must answer its own values.
  return new Proxy(
    { ...context },
    {
      get: (target, property, receiver) => {
        if (VALUE_READERS.has(property)) return value;
        return property === "row" ? row : Reflect.get(target, property, receiver);
      },
    },
  );
}
