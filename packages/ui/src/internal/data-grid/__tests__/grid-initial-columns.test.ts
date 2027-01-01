import { describe, expect, it } from "vite-plus/test";

import { GRID_COLUMN_MAX_DEPTH } from "../features/column-helpers/column-defs";
import { gridInitialColumnsOf } from "../grid-initial-columns";
import type { GridColumnDef } from "../grid-types";

interface Row {
  readonly title: string;
  readonly due: number;
}

describe("gridInitialColumnsOf", () => {
  it("lists every leaf, groups opened, with its label, whether it sorts and where its empty values go", () => {
    const columns: GridColumnDef<Row>[] = [
      { accessorKey: "title", header: "Title" },
      {
        id: "when",
        header: "When",
        columns: [
          { accessorKey: "due", header: () => "Due", enableSorting: false, meta: { nulls: "first" } },
          { id: "blank", accessorFn: () => "", header: "" },
        ],
      },
    ];
    expect(gridInitialColumnsOf(columns)).toEqual([
      { id: "title", label: "Title", sortable: true, nulls: null },
      { id: "due", label: "due", sortable: false, nulls: "first" },
      { id: "blank", label: "blank", sortable: true, nulls: null },
    ]);
  });

  it("stops at the engine's depth of groups", () => {
    let column: GridColumnDef<Row> = { accessorKey: "title", header: "Title" };
    for (let depth = 0; depth <= GRID_COLUMN_MAX_DEPTH; depth += 1)
      column = { id: `g${String(depth)}`, header: "G", columns: [column] };
    expect(gridInitialColumnsOf([column])).toEqual([]);
  });
});
