import type { GridFilterGroup, GridFilterNode } from "@repo/contracts";
import type { GridAllMatchingTarget } from "@repo/ui-kit-logic";
import { describe, expect, it } from "vite-plus/test";

import { FIRST_TODO_GRID_QUERY, toApiFilter, toApiQuery, toSelectionScope } from "../todo-grid-query";

/** The status filter with these choices. */
function status(...values: string[]): GridFilterNode {
  return { kind: "condition", field: "done", operator: "in", values };
}

/** A group of all of these. */
function all(...children: GridFilterNode[]): GridFilterGroup {
  return { kind: "group", combinator: "and", children };
}

const title: GridFilterNode = { kind: "condition", field: "title", operator: "contains", value: "milk" };

describe("toApiFilter", () => {
  it("asks for done or not done as a boolean", () => {
    expect(toApiFilter(all(status("true")))).toEqual(all({ kind: "condition", field: "done", operator: "eq", value: true }));
    expect(toApiFilter(all(status("false")))).toEqual(all({ kind: "condition", field: "done", operator: "eq", value: false }));
  });

  it("leaves out a choice of both or of neither, and a group it leaves empty", () => {
    expect(toApiFilter(all(status("true", "false")))).toBeNull();
    expect(toApiFilter(all(status(), title))).toEqual(all(title));
    expect(toApiFilter(all(all(status("true", "false")), title))).toEqual(all(title));
  });

  it("keeps every other condition, also inside a group", () => {
    expect(toApiFilter(all(all(title, status("true"))))).toEqual(
      all(all(title, { kind: "condition", field: "done", operator: "eq", value: true })),
    );
    expect(toApiFilter(null)).toBeNull();
  });
});

describe("toApiQuery", () => {
  it("changes only the filter", () => {
    expect(toApiQuery({ ...FIRST_TODO_GRID_QUERY, search: "milk", filter: all(status("false")) })).toEqual({
      ...FIRST_TODO_GRID_QUERY,
      search: "milk",
      filter: all({ kind: "condition", field: "done", operator: "eq", value: false }),
    });
  });
});

describe("toSelectionScope", () => {
  it("names picked rows by their ids", () => {
    expect(toSelectionScope({ kind: "rows", rowIds: ["a", "b"] })).toEqual({ kind: "explicit", ids: ["a", "b"] });
  });

  it("describes every matching todo by the filter in the API's terms, and counts on the count the grid had", () => {
    const target: GridAllMatchingTarget = {
      kind: "all-matching",
      queryKey: "key",
      filter: all(status("true")),
      search: "milk",
      excludedRowIds: ["a"],
      count: 12,
    };

    expect(toSelectionScope(target)).toEqual({
      kind: "all-matching",
      match: { filter: all({ kind: "condition", field: "done", operator: "eq", value: true }), search: "milk" },
      excluded: ["a"],
      expectedCount: 12,
    });
    expect(toSelectionScope({ ...target, count: null })).toMatchObject({ expectedCount: 0 });
  });
});
