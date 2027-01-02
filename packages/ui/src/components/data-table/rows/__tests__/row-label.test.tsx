import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { gridCellText, gridRowLabel } from "@repo/ui/components/data-table/rows/row-label";
import type { GridColumnDef } from "@repo/ui/internal/data-grid/grid-types";
import { useGrid } from "@repo/ui/internal/data-grid/use-grid";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

interface Thing {
  readonly id: string;
  readonly name: string;
}

/** The label of each row of a grid with these columns. */
function labelsOf(columns: readonly GridColumnDef<Thing>[], things: readonly Thing[]): readonly string[] {
  const { result } = renderHook(() =>
    useGrid<Thing>({
      data: things,
      columns,
      getRowId: (thing: Thing) => thing.id,
      features: [],
      warnings: createMemoryGridWarnings(),
    }),
  );
  return result.current.table.getRowModel().rows.map((row) => gridRowLabel(row));
}

describe("gridRowLabel", () => {
  it("names a row by its first data cell's text, skipping columns that read nothing, and by its id when empty", () => {
    const columns: readonly GridColumnDef<Thing>[] = [
      { id: "tick", header: "Tick", cell: () => "x" },
      { accessorKey: "name", header: "Name" },
    ];
    expect(
      labelsOf(columns, [
        { id: "1", name: "Chen" },
        { id: "2", name: "  " },
      ]),
    ).toEqual(["Chen", "2"]);
    expect(labelsOf([{ id: "tick", header: "Tick" }], [{ id: "3", name: "Bala" }])).toEqual(["3"]);
  });

  it("reads numbers, bigints and booleans as text, and nothing else", () => {
    expect([gridCellText(3), gridCellText(4n), gridCellText(false), gridCellText(null), gridCellText(new Date(0))]).toEqual([
      "3",
      "4",
      "false",
      null,
      null,
    ]);
  });
});
