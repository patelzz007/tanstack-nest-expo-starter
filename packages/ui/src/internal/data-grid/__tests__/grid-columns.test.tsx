import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { gridColumnLabel, useGrid } from "@repo/ui/internal/data-grid";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

interface Item {
  readonly id: string;
}

describe("gridColumnLabel", () => {
  it("is the column's label, else its text header, else its id", () => {
    const { result } = renderHook(() =>
      useGrid<Item>({
        data: [],
        columns: [
          { id: "a", header: "A header", meta: { label: "A label" } },
          { id: "b", header: "B header" },
          { id: "c", header: () => "C" },
        ],
        getRowId: (item: Item) => item.id,
        features: [],
        warnings: createMemoryGridWarnings(),
      }),
    );
    expect(result.current.table.getAllLeafColumns().map(gridColumnLabel)).toEqual(["A label", "B header", "c"]);
  });
});
