import type { GridFilterGroup } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { filterTreeOf, GRID_FILTER_TREE_ID, withFilterTree } from "../filter-tree-slice";

const TREE: GridFilterGroup = {
  kind: "group",
  combinator: "or",
  children: [{ kind: "condition", field: "title", operator: "contains", value: "milk" }],
};

describe("the filter tree in the column filters", () => {
  it("reads the tree, and nothing from an entry the contract refuses", () => {
    expect(filterTreeOf([])).toBeNull();
    expect(
      filterTreeOf([
        { id: "title", value: "milk" },
        { id: GRID_FILTER_TREE_ID, value: TREE },
      ]),
    ).toEqual(TREE);
    expect(filterTreeOf([{ id: GRID_FILTER_TREE_ID, value: { kind: "group", combinator: "and", children: [] } }])).toBeNull();
    expect(filterTreeOf([{ id: GRID_FILTER_TREE_ID, value: "milk" }])).toBeNull();
  });

  it("adds the tree last, replaces it in its place, and takes it out", () => {
    const added = withFilterTree([{ id: "title", value: "milk" }], TREE);
    expect(added).toEqual([
      { id: "title", value: "milk" },
      { id: GRID_FILTER_TREE_ID, value: TREE },
    ]);
    const other: GridFilterGroup = { ...TREE, combinator: "and" };
    const replaced = withFilterTree(
      [
        { id: GRID_FILTER_TREE_ID, value: TREE },
        { id: "done", value: true },
      ],
      other,
    );
    expect(replaced).toEqual([
      { id: GRID_FILTER_TREE_ID, value: other },
      { id: "done", value: true },
    ]);
    expect(withFilterTree(added, null)).toEqual([{ id: "title", value: "milk" }]);
  });
});
