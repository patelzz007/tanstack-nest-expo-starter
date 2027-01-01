import type { GridFilterCondition, GridFilterGroup } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { gridFilterOf } from "../../../source/grid-query-of";
import { GRID_FILTER_TREE_ID } from "../../filter-builder/filter-tree-slice";
import type { GridColumnFilterEntry } from "../../filtering/filtering";
import { columnFiltersOfFilter } from "../url-filter-split";

const ENTRIES: readonly GridColumnFilterEntry[] = [
  { id: "title", editor: { kind: "text" } },
  { id: "status", editor: { kind: "select", options: [{ value: "open", label: "Open" }] } },
  { id: "tags", editor: { kind: "multi-select", options: [{ value: "a", label: "A" }] } },
  { id: "due", editor: { kind: "date-range" } },
  { id: "since", editor: { kind: "date-range" } },
];
const SILENT = { warn: (): void => undefined };
const OR: GridFilterGroup = {
  kind: "group",
  combinator: "or",
  children: [
    { kind: "condition", field: "title", operator: "contains", value: "a" },
    { kind: "condition", field: "status", operator: "in", values: ["open"] },
  ],
};
const BIG: GridFilterCondition = { kind: "condition", field: "points", operator: "gte", value: 5 };

describe("columnFiltersOfFilter", () => {
  it("gives every filter bar control its value back, and the rest as the builder's tree", () => {
    const filters = [
      { id: "title", value: "milk" },
      { id: "status", value: ["open"] },
      { id: "tags", value: ["a", 2] },
      { id: "due", value: { from: 10, to: 20 } },
      { id: "since", value: { from: null, to: 30 } },
      { id: GRID_FILTER_TREE_ID, value: { kind: "group", combinator: "and", children: [BIG, OR] } },
    ];
    expect(columnFiltersOfFilter(gridFilterOf(filters, SILENT), ENTRIES)).toEqual(filters);
  });

  it("reads nothing from no filter, and an OR filter as a tree as it is", () => {
    expect(columnFiltersOfFilter(null, ENTRIES)).toEqual([]);
    expect(columnFiltersOfFilter(OR, ENTRIES)).toEqual([{ id: GRID_FILTER_TREE_ID, value: OR }]);
  });

  it("leaves in the tree what no control can show, and keeps one condition per control", () => {
    const twice: GridFilterGroup = {
      kind: "group",
      combinator: "and",
      children: [
        { kind: "condition", field: "title", operator: "startsWith", value: "a" },
        { kind: "condition", field: "title", operator: "contains", value: "b" },
        { kind: "condition", field: "title", operator: "contains", value: "c" },
        OR,
      ],
    };
    expect(columnFiltersOfFilter(twice, ENTRIES)).toEqual([
      { id: "title", value: "b" },
      {
        id: GRID_FILTER_TREE_ID,
        value: {
          kind: "group",
          combinator: "and",
          children: [twice.children.at(0), twice.children.at(2), OR],
        },
      },
    ]);
  });
});

describe("columnFiltersOfFilter with only controls' conditions", () => {
  it("gives no tree when every condition has a control", () => {
    const only: GridFilterGroup = {
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "status", operator: "in", values: ["open"] }],
    };
    expect(columnFiltersOfFilter(only, ENTRIES)).toEqual([{ id: "status", value: ["open"] }]);
  });
});
