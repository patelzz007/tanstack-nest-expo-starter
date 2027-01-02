// A sheet's save as the API's row changes (#51): each changed cell a field of its row, a row's cells in one change.
import { gridTransactionCommand, type GridModelChange, type GridTransactionCommand } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { sheetRowWrites } from "@/features/showcase/application/showcase-sheet-writes";

/** A cell that changed from `previous` to `value`. */
function cell(
  rowId: string,
  columnId: string,
  value: string | number | null,
  previous: string | number | null = 0,
): GridModelChange {
  return { kind: "cell", rowId, columnId, previous, value };
}

/** The command of a save that made `changes`. */
function saved(changes: readonly GridModelChange[]): GridTransactionCommand {
  return gridTransactionCommand({ id: "t-1", origin: "fill", commands: [{ type: "clear-cells", cells: [] }] }, changes);
}

describe("a sheet's save on the API", () => {
  it("sends a row's cells in one change, naming the cell when it is the only one", () => {
    expect(
      sheetRowWrites("lines", saved([cell("r-1", "stock", 4), cell("r-1", "price", null), cell("r-2", "stock", 4)])),
    ).toEqual([
      { datasetId: "lines", rowId: "r-1", changes: { stock: 4, price: null }, version: null },
      { datasetId: "lines", rowId: "r-2", columnId: "stock", changes: { stock: 4 }, version: null },
    ]);
  });

  it("saves each cell as the sheet says, and sends nothing for a save that changed no cell", () => {
    const upper = (_columnId: string, value: string | number | boolean | null): string | number | boolean | null =>
      String(value).toUpperCase();
    expect(sheetRowWrites("rota", saved([cell("s-1", "Mon", "n", "D")]), upper)).toEqual([
      { datasetId: "rota", rowId: "s-1", columnId: "Mon", changes: { Mon: "N" }, version: null },
    ]);
    expect(sheetRowWrites("rota", saved([]))).toEqual([]);
  });

  it("refuses a save that adds or removes a row of the sheet", () => {
    expect(
      sheetRowWrites("lines", saved([cell("r-1", "stock", 4), { kind: "row-inserted", rowId: "r-9", index: 2 }])),
    ).toBeNull();
  });
});
