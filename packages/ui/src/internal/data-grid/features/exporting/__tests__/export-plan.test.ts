import type { PivotExportMatrix } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import {
  defaultExportRows,
  defaultExportValues,
  type ExportChoices,
  exportColumnCounts,
  exportCommandOf,
  exportRowsOptions,
  selectionCount,
} from "../export-plan";
import { allMatching, selectionOf, TODO_COLUMNS, todoSource } from "./export-fixtures";

describe("selectionCount", () => {
  it("counts picked rows, and everything matching less the rows left out", () => {
    expect(selectionCount(selectionOf(["1", "2"]))).toBe(2);
    expect(selectionCount(allMatching(["1"], 40))).toBe(39);
    expect(selectionCount(allMatching(["1", "2"], 1))).toBe(0);
    expect(selectionCount(allMatching([], null))).toBeNull();
  });
});

describe("exportRowsOptions", () => {
  it("offers only the page when the grid cannot select and there is no server export", () => {
    expect(exportRowsOptions(todoSource(null), false)).toEqual([{ rows: "current-page", count: 2, unavailable: null }]);
  });

  it("offers the selection, disabled with a reason while nothing is selected", () => {
    expect(exportRowsOptions(todoSource(selectionOf([])), false)).toEqual([
      { rows: "current-page", count: 2, unavailable: null },
      { rows: "selected", count: 0, unavailable: "nothing-selected" },
    ]);
    expect(exportRowsOptions(todoSource(selectionOf(["3"])), false).at(1)).toEqual({
      rows: "selected",
      count: 1,
      unavailable: null,
    });
  });

  it("needs a server export for a selection of everything matching", () => {
    expect(exportRowsOptions(todoSource(allMatching([], 40)), false).at(1)?.unavailable).toBe("needs-server");
    expect(exportRowsOptions(todoSource(allMatching(["1"], 40)), true).at(1)).toEqual({
      rows: "selected",
      count: 39,
      unavailable: null,
    });
  });

  it("counts the pivot's rows as the page when the grid shows a pivot", () => {
    const pivot = { title: "P", rowHeaders: ["R"], columns: [], valueType: "number", rows: [] } satisfies PivotExportMatrix;
    expect(exportRowsOptions(todoSource(null, { pivot }), false).at(0)?.count).toBe(0);
  });

  it("offers every matching row only with a server export, with the count when the server gives one", () => {
    expect(exportRowsOptions(todoSource(null), true).at(1)).toEqual({ rows: "all-matching", count: 40, unavailable: null });
    expect(exportRowsOptions(todoSource(null, { matchingCount: null }), true).at(1)?.count).toBeNull();
  });
});

describe("defaultExportRows", () => {
  it("opens on the selection when it can be exported, the page otherwise", () => {
    expect(defaultExportRows(exportRowsOptions(todoSource(selectionOf(["1"])), false))).toBe("selected");
    expect(defaultExportRows(exportRowsOptions(todoSource(selectionOf([])), false))).toBe("current-page");
    expect(defaultExportRows(exportRowsOptions(todoSource(null), true))).toBe("current-page");
  });
});

describe("defaultExportValues", () => {
  it("starts a spreadsheet or JSON raw, and CSV or PDF as shown", () => {
    expect([defaultExportValues("xlsx"), defaultExportValues("json")]).toEqual(["raw", "raw"]);
    expect([defaultExportValues("csv"), defaultExportValues("pdf")]).toEqual(["formatted", "formatted"]);
  });
});

describe("exportColumnCounts", () => {
  it("counts the shown columns and every permitted one", () => {
    expect(exportColumnCounts(TODO_COLUMNS)).toEqual({ visible: 2, all: 3 });
  });

  it("treats a column as shown and exportable unless it says otherwise", () => {
    expect(
      exportColumnCounts([
        { id: "a", header: "A", value: (): string => "" },
        { id: "b", header: "B", value: (): string => "", visible: false },
      ]),
    ).toEqual({ visible: 1, all: 1 });
  });
});

describe("exportCommandOf", () => {
  const choices = { format: "csv", columns: "visible", values: "formatted" } satisfies Omit<ExportChoices, "rows">;

  it("exports the page", () => {
    expect(exportCommandOf({ ...choices, rows: "current-page" }, todoSource(null), "Todos")).toEqual({
      kind: "export",
      format: "csv",
      rows: { kind: "current-page" },
      columns: "visible",
      values: "formatted",
      fileName: "Todos",
    });
  });

  it("exports the picked rows, or everything matching less the rows left out", () => {
    expect(exportCommandOf({ ...choices, rows: "selected" }, todoSource(selectionOf(["2"])), "T").rows).toEqual({
      kind: "selected",
      rowIds: ["2"],
    });
    expect(exportCommandOf({ ...choices, rows: "selected" }, todoSource(allMatching(["1"], 40)), "T").rows).toEqual({
      kind: "all-matching",
      excludedIds: ["1"],
    });
    expect(exportCommandOf({ ...choices, rows: "selected" }, todoSource(null), "T").rows).toEqual({
      kind: "selected",
      rowIds: [],
    });
  });

  it("exports every matching row through the server", () => {
    expect(exportCommandOf({ ...choices, rows: "all-matching" }, todoSource(selectionOf(["1"])), "T").rows).toEqual({
      kind: "all-matching",
      excludedIds: [],
    });
  });
});
