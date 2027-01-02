// Which cell an edit is on: only a column with an editor has one, a cell the table no longer holds has none, a name
// falls back to the ids when the table no longer has the row or column, and an editor reads the rest of its row.
import { type DataTableColumnDef } from "@repo/ui/components/data-table";
import { cellEditor } from "@repo/ui/components/data-table-cells/data-table-cells";
import { cellIdsOf, closestCellOf } from "@repo/ui/components/data-table/editing/data-table-edit-surface";
import {
  editNamesOf,
  editRowOf,
  editTargetById,
  editTargetOf,
  numberSeparatorsOf,
  separatorsOfParts,
} from "@repo/ui/components/data-table/editing/edit-target";
import { initialGridEditingState } from "@repo/ui/internal/data-grid/features/editing/editing-state";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { ServedDataTable } from "../../../../../test/served-data-table";

interface Line {
  readonly id: string;
  readonly item: string;
  readonly price: number;
  readonly currency: string;
}

const VIEWER = { separators: { decimal: ".", group: "," }, timeZone: "UTC" };

/** What the first cell can tell of editing, written out by its renderer. */
const columns: readonly DataTableColumnDef<Line>[] = [
  {
    accessorKey: "item",
    header: "Item",
    cell: (context) => {
      const state = initialGridEditingState();
      const price = context.table.getColumn("price");
      const priced = price === undefined ? null : editTargetOf(context.row, price, state, VIEWER);
      const said = [
        editTargetOf(context.row, context.column, state, VIEWER) === null ? "plain" : "editable",
        priced?.behaviour.draftOf(12_345, null).kind ?? "none",
        editRowOf(context.row).value("currency"),
        editTargetById(context.table, { rowId: "gone", columnId: "price" }, state, VIEWER) === null ? "no row" : "row",
        editTargetById(context.table, { rowId: "1", columnId: "gone" }, state, VIEWER) === null ? "no column" : "column",
        editTargetById(context.table, { rowId: "1", columnId: "price" }, state, VIEWER)?.align ?? "none",
        Object.values(editNamesOf(context.table, (row) => row.id, { rowId: "gone", columnId: "gone" })).join("/"),
      ];
      return <span data-testid="said">{said.join("|")}</span>;
    },
  },
  {
    accessorKey: "price",
    header: "Price",
    meta: { align: "end", editor: cellEditor("money", { currency: "MYR", currencyFor: (row) => String(row.value("currency")) }) },
  },
  { accessorKey: "currency", header: "Currency" },
];

describe("an edit's target", () => {
  it("is only a column with an editor, in a row and column the table holds, reading the rest of its row", () => {
    render(
      <ServedDataTable
        rows={[{ id: "1", item: "Bolt", price: 12_345, currency: "JPY" }]}
        columns={columns}
        getRowId={(line) => line.id}
        aria-label="Lines"
      />,
    );
    expect(screen.getByTestId("said")).toHaveTextContent("plain|text|JPY|no row|no column|end|gone/gone");
  });

  it("reads the viewer's number marks, with the plain ones where a language writes none", () => {
    expect(numberSeparatorsOf("de")).toEqual({ decimal: ",", group: "." });
    expect(separatorsOfParts([])).toEqual({ decimal: ".", group: "," });
  });

  it("finds the cell an event is in and its ids, and nothing for anything else", () => {
    const table = document.createElement("table");
    const row = table.insertRow();
    row.dataset.rowId = "1";
    const cell = row.insertCell();
    cell.dataset.columnId = "item";
    const inside = document.createElement("span");
    cell.append(inside);
    expect(closestCellOf(inside)).toBe(cell);
    expect(closestCellOf(null)).toBeNull();
    expect(cellIdsOf(cell)).toEqual({ rowId: "1", columnId: "item" });
    expect(cellIdsOf(document.createElement("td"))).toBeNull();
  });
});
