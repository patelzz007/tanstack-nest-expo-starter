import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { expanding, gridTreePositionOf } from "@repo/ui/internal/data-grid/features/expanding/expanding";
import type { GridFeature } from "@repo/ui/internal/data-grid/grid-feature";
import type { GridColumnDef } from "@repo/ui/internal/data-grid/grid-types";
import { useGrid } from "@repo/ui/internal/data-grid/use-grid";
import { createFilteredRowModel, globalFilteringFeature } from "@tanstack/react-table";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

interface Node {
  readonly id: string;
  readonly name: string;
  readonly kids?: readonly Node[];
}

const nodes: readonly Node[] = [
  { id: "a", name: "alpha", kids: [{ id: "a1", name: "alpha one" }] },
  { id: "b", name: "beta" },
];
const columns: readonly GridColumnDef<Node>[] = [{ accessorKey: "name", header: "Name" }];

describe("expanding()", () => {
  it("registers TanStack's row expanding with its row model, and passes paginateExpandedRows on", () => {
    const plain = expanding();
    expect(plain.id).toBe("expanding");
    expect(Object.keys(plain.tableFeatures)).toEqual(["rowExpandingFeature", "expandedRowModel"]);
    expect(plain.tableOptions).toEqual({ enableExpanding: true });
    expect(expanding({ paginateExpandedRows: false }).tableOptions).toEqual({
      enableExpanding: true,
      paginateExpandedRows: false,
    });
    expect(plain.config?.expanding?.labels.expand("alpha")).toBe("Expand alpha");
    expect(plain.transformColumns?.<Node>([], [])).toEqual([]);
  });

  it("places a row the filters hide at the first of one, so a pinned row kept outside the model still reads", () => {
    const search: GridFeature = {
      id: "globalSearch",
      requires: [],
      tableFeatures: { globalFilteringFeature, filteredRowModel: createFilteredRowModel() },
    };
    const { result } = renderHook(() =>
      useGrid<Node>({
        data: nodes,
        columns,
        getRowId: (node: Node) => node.id,
        getSubRows: (node: Node) => node.kids,
        features: [expanding(), search],
        warnings: createMemoryGridWarnings(),
        initialState: { globalFilter: "beta" },
      }),
    );
    const { table } = result.current;
    const hidden = table.getCoreRowModel().flatRows.find((row) => row.id === "a1");
    expect(hidden === undefined ? null : gridTreePositionOf(hidden)).toEqual({ level: 2, setSize: 1, posInSet: 1 });
    const shown = table.getRowModel().rows.find((row) => row.id === "b");
    expect(shown === undefined ? null : gridTreePositionOf(shown)).toEqual({ level: 1, setSize: 1, posInSet: 1 });
  });
});
