import type { GridFilterCondition, GridFilterGroup, GridQuery } from "@repo/contracts";
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { sampleQueryArbitrary } from "../../../../test/data-grid/grid-fixtures";
import {
  emptyGridQuery,
  gridQueryKey,
  gridViewKey,
  type GridRowSelection,
  createSelectionScope,
  isGridSelectionCurrent,
  simplifyGridFilter,
} from "../../index";

const a: GridFilterCondition = { kind: "condition", field: "title", operator: "contains", value: "milk" };
const b: GridFilterCondition = { kind: "condition", field: "status", operator: "in", values: ["A", "B"] };
const group = (combinator: "and" | "or", ...children: GridFilterGroup["children"]): GridFilterGroup => ({
  kind: "group",
  combinator,
  children,
});
const base: GridQuery = emptyGridQuery(20);

describe("gridQueryKey", () => {
  it("is the same for filters written differently that mean the same", () => {
    const reordered: GridFilterCondition = { ...b, values: ["B", "A", "A"] };
    const one = gridQueryKey({ filter: group("and", a, b), search: "Milk bread" });
    const other = gridQueryKey({ filter: group("and", group("and", reordered), a, a), search: "  bread  MILK " });
    expect(other).toBe(one);
  });

  it("differs when the rows that match can differ", () => {
    const key = gridQueryKey({ filter: group("and", a, b), search: "" });
    expect(gridQueryKey({ filter: group("or", a, b), search: "" })).not.toBe(key);
    expect(gridQueryKey({ filter: group("and", a), search: "" })).not.toBe(key);
    expect(gridQueryKey({ filter: group("and", a, b), search: "x" })).not.toBe(key);
    expect(gridQueryKey({ filter: null, search: "" })).toBe("v1|filter:|search:[]");
  });

  it("ignores the order, the grouping and the page", () => {
    const sorted: GridQuery = {
      ...base,
      sorting: [{ field: "title", direction: "desc", nulls: "first" }],
      grouping: ["status"],
      pagination: { kind: "offset", pageIndex: 3, pageSize: 50 },
    };
    expect(gridQueryKey(sorted)).toBe(gridQueryKey(base));
  });

  it("is the same before and after simplification, for any query", () => {
    fc.assert(
      fc.property(sampleQueryArbitrary, (query) => {
        expect(gridQueryKey({ ...query, filter: simplifyGridFilter(query.filter) })).toBe(gridQueryKey(query));
      }),
    );
  });
});

describe("gridViewKey", () => {
  it("adds the order, the grouping and the page to the query key", () => {
    const key = gridViewKey(base);
    expect(key.startsWith(gridQueryKey(base))).toBe(true);
    expect(gridViewKey({ ...base, sorting: [{ field: "title", direction: "asc", nulls: "last" }] })).not.toBe(key);
    expect(gridViewKey({ ...base, grouping: ["status"] })).not.toBe(key);
    expect(gridViewKey({ ...base, pagination: { kind: "offset", pageIndex: 1, pageSize: 20 } })).not.toBe(key);
  });

  it("is deterministic", () => {
    fc.assert(
      fc.property(sampleQueryArbitrary, (query) => {
        expect(gridViewKey(structuredClone(query))).toBe(gridViewKey(query));
      }),
    );
  });
});

describe("isGridSelectionCurrent", () => {
  it("keeps a selection, picked or all-matching, only while the query key holds", () => {
    const query = { filter: group("and", a), search: "" };
    const picked = createSelectionScope(gridQueryKey(query));
    expect(isGridSelectionCurrent(picked, query)).toBe(true);
    expect(isGridSelectionCurrent(picked, { ...query, search: "bread" })).toBe(false);
    const all: GridRowSelection = { kind: "all-matching", queryKey: gridQueryKey(query), excluded: new Set(), total: 20_000 };
    expect(isGridSelectionCurrent(all, query)).toBe(true);
    expect(isGridSelectionCurrent(all, { ...query, search: "bread" })).toBe(false);
  });
});
