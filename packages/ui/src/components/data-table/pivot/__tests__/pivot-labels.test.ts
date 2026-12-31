import { DEFAULT_PIVOT_LABELS } from "@repo/ui/components/data-table";
import { describe, expect, it } from "vite-plus/test";

describe("the pivot copy", () => {
  it("counts in the singular and the plural, and names an empty axis", () => {
    expect(DEFAULT_PIVOT_LABELS.hiddenByFilters(1)).toBe("1 record hidden by the filters.");
    expect(DEFAULT_PIVOT_LABELS.otherColumns(1)).toBe("1 more column");
    expect(DEFAULT_PIVOT_LABELS.otherColumns(3)).toBe("3 more columns");
    expect(DEFAULT_PIVOT_LABELS.serverTruncated(1)).toMatch(/^The server left out 1 group past/u);
    expect(DEFAULT_PIVOT_LABELS.caption([], [])).toBe("Pivot of all records by nothing");
  });
});
