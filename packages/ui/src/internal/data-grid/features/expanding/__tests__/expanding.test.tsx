import { expanding } from "@repo/ui/internal/data-grid/features/expanding/expanding";
import { describe, expect, it } from "vite-plus/test";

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
});
