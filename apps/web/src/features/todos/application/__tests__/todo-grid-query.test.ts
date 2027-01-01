import type { GridFilterGroup } from "@repo/contracts";
import type { GridAllMatchingTarget } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { toSelectionScope } from "../todo-grid-query";

const done: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [{ kind: "condition", field: "done", operator: "eq", value: true }],
};

describe("toSelectionScope", () => {
  it("names picked rows by their ids", () => {
    expect(toSelectionScope({ kind: "rows", rowIds: ["a", "b"] })).toEqual({ kind: "explicit", ids: ["a", "b"] });
  });

  it("describes every matching todo by the grid's filter and search, and counts on the count the grid had", () => {
    const target: GridAllMatchingTarget = {
      kind: "all-matching",
      queryKey: "key",
      filter: done,
      search: "milk",
      excludedRowIds: ["a"],
      count: 12,
    };

    expect(toSelectionScope(target)).toEqual({
      kind: "all-matching",
      match: { filter: done, search: "milk" },
      excluded: ["a"],
      expectedCount: 12,
    });
    expect(toSelectionScope({ ...target, count: null })).toMatchObject({ expectedCount: 0 });
  });
});
