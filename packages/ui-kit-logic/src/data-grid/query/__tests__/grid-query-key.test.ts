import type { GridFilterCondition, GridFilterGroup, GridQuery } from "@repo/contracts";
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { sampleQueryArbitrary } from "../../../../test/data-grid/grid-fixtures";
import {
  emptyGridQuery,
  gridMatchKey,
  gridQueryKey,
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

describe("gridMatchKey", () => {
  it("is the same for filters written differently that mean the same", () => {
    const reordered: GridFilterCondition = { ...b, values: ["B", "A", "A"] };
    const one = gridMatchKey({ filter: group("and", a, b), search: "Milk bread" });
    const other = gridMatchKey({ filter: group("and", group("and", reordered), a, a), search: "  bread  MILK " });
    expect(other).toBe(one);
  });

  it("differs when the rows that match can differ", () => {
    const key = gridMatchKey({ filter: group("and", a, b), search: "" });
    expect(gridMatchKey({ filter: group("or", a, b), search: "" })).not.toBe(key);
    expect(gridMatchKey({ filter: group("and", a), search: "" })).not.toBe(key);
    expect(gridMatchKey({ filter: group("and", a, b), search: "x" })).not.toBe(key);
    expect(gridMatchKey({ filter: null, search: "" })).toBe("v1|filter:|search:[]");
  });

  it("ignores the order, the grouping and the page", () => {
    const sorted: GridQuery = {
      ...base,
      sorting: [{ field: "title", direction: "desc", nulls: "first" }],
      grouping: ["status"],
      pagination: { kind: "offset", pageIndex: 3, pageSize: 50 },
    };
    expect(gridMatchKey(sorted)).toBe(gridMatchKey(base));
  });

  it("is the same before and after simplification, for any query", () => {
    fc.assert(
      fc.property(sampleQueryArbitrary, (query) => {
        expect(gridMatchKey({ ...query, filter: simplifyGridFilter(query.filter) })).toBe(gridMatchKey(query));
      }),
    );
  });
});

describe("gridQueryKey", () => {
  it("adds the order, the grouping and the page to the match key", () => {
    const key = gridQueryKey(base);
    expect(key.startsWith(gridMatchKey(base))).toBe(true);
    expect(gridQueryKey({ ...base, sorting: [{ field: "title", direction: "asc", nulls: "last" }] })).not.toBe(key);
    expect(gridQueryKey({ ...base, grouping: ["status"] })).not.toBe(key);
    expect(gridQueryKey({ ...base, pagination: { kind: "offset", pageIndex: 1, pageSize: 20 } })).not.toBe(key);
  });

  it("is deterministic", () => {
    fc.assert(
      fc.property(sampleQueryArbitrary, (query) => {
        expect(gridQueryKey(structuredClone(query))).toBe(gridQueryKey(query));
      }),
    );
  });
});

describe("isGridSelectionCurrent", () => {
  it("keeps a selection, picked or all-matching, only while the match key holds", () => {
    const query = { filter: group("and", a), search: "" };
    const picked = createSelectionScope(gridMatchKey(query));
    expect(isGridSelectionCurrent(picked, query)).toBe(true);
    expect(isGridSelectionCurrent(picked, { ...query, search: "bread" })).toBe(false);
    const all: GridRowSelection = { kind: "all-matching", queryKey: gridMatchKey(query), excluded: new Set(), total: 20_000 };
    expect(isGridSelectionCurrent(all, query)).toBe(true);
    expect(isGridSelectionCurrent(all, { ...query, search: "bread" })).toBe(false);
  });
});
