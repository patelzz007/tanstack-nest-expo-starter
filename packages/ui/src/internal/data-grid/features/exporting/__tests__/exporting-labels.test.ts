import { describe, expect, it } from "vite-plus/test";

import { DEFAULT_EXPORTING_LABELS } from "../exporting-labels";

const labels = DEFAULT_EXPORTING_LABELS;

describe("DEFAULT_EXPORTING_LABELS", () => {
  it("names each format", () => {
    expect([labels.format("csv"), labels.format("xlsx"), labels.format("json"), labels.format("pdf")]).toEqual([
      "CSV",
      "Excel (XLSX)",
      "JSON",
      "PDF",
    ]);
    expect(labels.title("xlsx")).toBe("Export as Excel (XLSX)");
  });

  it("counts rows in the singular and the plural, and leaves out a count that is not known", () => {
    expect(labels.currentPage(1)).toBe("This page (1 row)");
    expect(labels.currentPage(50)).toBe("This page (50 rows)");
    expect(labels.selected(3)).toBe("Selected rows (3 rows)");
    expect(labels.selected(null)).toBe("Selected rows");
    expect(labels.allMatching(1200)).toBe("Every matching row (1,200 rows)");
    expect(labels.allMatching(null)).toBe("Every matching row");
  });

  it("counts columns", () => {
    expect(labels.visibleColumns(4)).toBe("Shown columns (4)");
    expect(labels.allColumns(6)).toBe("Every column you may see (6)");
  });

  it("says what was saved", () => {
    expect(labels.done("todos.csv", 2)).toBe("Saved todos.csv with 2 rows.");
    expect(labels.done("todos.csv", null)).toBe("Saved todos.csv.");
  });
});
