import type { GridFilterCondition, GridFilterGroup } from "@repo/contracts";
import { describe, expect, it } from "vite-plus/test";

import { sampleCatalog } from "../../../../test/data-grid/grid-fixtures";
import { gridFilterChips, removeGridFilterAt } from "../../index";

const catalog = sampleCatalog();
const status: GridFilterCondition = { kind: "condition", field: "status", operator: "in", values: ["ACTIVE", "GONE"] };
const revenue: GridFilterCondition = { kind: "condition", field: "revenue", operator: "between", from: 1, to: 10 };
const empty: GridFilterCondition = { kind: "condition", field: "ghost", operator: "isEmpty" };
const filter: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [status, { kind: "group", combinator: "or", children: [revenue, empty] }],
};

describe("gridFilterChips", () => {
  it("gives a chip for the search and for each condition, however deep, with labels from the catalogue", () => {
    expect(gridFilterChips({ filter, search: "milk" }, catalog)).toEqual([
      { kind: "search", key: "search", search: "milk" },
      {
        kind: "condition",
        key: "0",
        path: [0],
        field: "status",
        fieldLabel: "Status",
        fieldKind: "enum",
        operator: "in",
        values: [
          { value: "ACTIVE", label: "Active" },
          { value: "GONE", label: null },
        ],
        combinator: "and",
        depth: 0,
      },
      {
        kind: "condition",
        key: "1.0",
        path: [1, 0],
        field: "revenue",
        fieldLabel: "Revenue",
        fieldKind: "number",
        operator: "between",
        values: [
          { value: 1, label: null },
          { value: 10, label: null },
        ],
        combinator: "or",
        depth: 1,
      },
      {
        kind: "condition",
        key: "1.1",
        path: [1, 1],
        field: "ghost",
        fieldLabel: "ghost",
        fieldKind: null,
        operator: "isEmpty",
        values: [],
        combinator: "or",
        depth: 1,
      },
    ]);
  });

  it("gives no chips for no filter and a blank search", () => {
    expect(gridFilterChips({ filter: null, search: "  " }, catalog)).toEqual([]);
  });
});

describe("removeGridFilterAt", () => {
  it("removes the node at a chip's path, and the groups it leaves empty", () => {
    expect(removeGridFilterAt(filter, [1, 0])).toEqual({
      kind: "group",
      combinator: "and",
      children: [status, { kind: "group", combinator: "or", children: [empty] }],
    });
    expect(removeGridFilterAt(removeGridFilterAt(filter, [1, 0]), [1, 0])).toEqual({
      kind: "group",
      combinator: "and",
      children: [status],
    });
    expect(removeGridFilterAt(filter, [1])).toEqual({ kind: "group", combinator: "and", children: [status] });
    expect(removeGridFilterAt({ kind: "group", combinator: "and", children: [status] }, [0])).toBeNull();
  });

  it("changes nothing for a path that leads nowhere", () => {
    for (const path of [[], [5], [-1], [0.5], [0, 0], [1, 9]]) expect(removeGridFilterAt(filter, path)).toEqual(filter);
    expect(removeGridFilterAt(null, [0])).toBeNull();
  });
});
