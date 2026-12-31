import { GRID_MAX_FACET_VALUES, type GridFacetRequest, GridFacetsSchema, type GridFilterGroup } from "@repo/contracts";
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { sampleCatalog, type SampleRow, sampleRowArbitrary } from "../../../../test/data-grid/grid-fixtures";
import { computeGridFacets, createMemoryGridWarnings, withoutGridField } from "../../index";

const catalog = sampleCatalog();
const rows: readonly SampleRow[] = [
  { id: "a", title: "Milk", status: "ACTIVE", tags: ["x", "y"], done: true, revenue: 2 },
  { id: "b", title: "Bread", status: "PAUSED", tags: ["x"], done: false, revenue: 10 },
  { id: "c", title: "Milk", status: "ACTIVE", tags: [], done: true, revenue: 2 },
  { id: "d", title: "Eggs", status: null, tags: ["x", "x"], done: null, revenue: 1 },
];
const active: GridFilterGroup = {
  kind: "group",
  combinator: "and",
  children: [
    { kind: "condition", field: "status", operator: "eq", value: "ACTIVE" },
    { kind: "group", combinator: "or", children: [{ kind: "condition", field: "status", operator: "isNotEmpty" }] },
  ],
};

/** A facet request of `fields` among the rows `filter` and `search` match. */
function request(fields: string[], filter: GridFilterGroup | null = null, search = ""): GridFacetRequest {
  return { match: { filter, search }, fields };
}

describe("withoutGridField", () => {
  it("removes every condition on the field and the groups it leaves empty", () => {
    const mixed: GridFilterGroup = {
      ...active,
      children: [...active.children, { kind: "condition", field: "done", operator: "eq", value: true }],
    };
    expect(withoutGridField(mixed, "status")).toEqual({
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "done", operator: "eq", value: true }],
    });
    expect(withoutGridField(active, "status")).toBeNull();
    expect(withoutGridField(active, "done")).toEqual(active);
    expect(withoutGridField(null, "status")).toBeNull();
  });
});

describe("computeGridFacets", () => {
  it("counts each value, the most frequent first, with the empty value last", () => {
    expect(computeGridFacets(rows, request(["status"]), catalog, createMemoryGridWarnings())).toEqual({
      facets: [
        {
          field: "status",
          values: [
            { value: "ACTIVE", count: 2 },
            { value: "PAUSED", count: 1 },
            { value: null, count: 1 },
          ],
          otherCount: 0,
        },
      ],
    });
  });

  it("leaves out the field's own conditions, and keeps the other filters and the search", () => {
    const own = computeGridFacets(rows, request(["status"], active), catalog, createMemoryGridWarnings());
    expect(own.facets.at(0)?.values.map((entry) => entry.value)).toEqual(["ACTIVE", "PAUSED", null]);
    const other = computeGridFacets(rows, request(["done"], active), catalog, createMemoryGridWarnings());
    expect(other.facets.at(0)?.values).toEqual([{ value: true, count: 2 }]);
    const searched = computeGridFacets(rows, request(["status"], null, "milk"), catalog, createMemoryGridWarnings());
    expect(searched.facets.at(0)?.values).toEqual([{ value: "ACTIVE", count: 2 }]);
  });

  it("counts each value of a list once per row, and an empty list as the empty value", () => {
    const tags = computeGridFacets(rows, request(["tags"]), catalog, createMemoryGridWarnings());
    expect(tags.facets.at(0)?.values).toEqual([
      { value: "x", count: 3 },
      { value: "y", count: 1 },
      { value: null, count: 1 },
    ]);
  });

  it("orders equal counts as the API does: by value as text, numbers by their value", () => {
    const tied: SampleRow[] = [
      { id: "1", revenue: 10 },
      { id: "2", revenue: 9 },
      { id: "3", title: "b" },
      { id: "4", title: "a" },
      { id: "5", done: true },
      { id: "6", done: false },
    ];
    const facets = computeGridFacets(tied, request(["revenue", "title", "done"]), catalog, createMemoryGridWarnings());
    expect(facets.facets.map((facet) => facet.values.map((entry) => entry.value))).toEqual([
      [null, 9, 10],
      [null, "a", "b"],
      [null, false, true],
    ]);
  });

  it("lists the first values up to the limit and counts the rows of the others", () => {
    const facets = computeGridFacets(rows, request(["title"]), catalog, createMemoryGridWarnings(), 1);
    expect(facets.facets).toEqual([{ field: "title", values: [{ value: "Milk", count: 2 }], otherCount: 2 }]);
    const many: SampleRow[] = Array.from({ length: GRID_MAX_FACET_VALUES + 5 }, (_: undefined, index: number) => ({
      id: String(index),
      revenue: index,
    }));
    const bounded = computeGridFacets(many, request(["revenue"]), catalog, createMemoryGridWarnings(), 5000);
    expect(bounded.facets.at(0)?.values).toHaveLength(GRID_MAX_FACET_VALUES);
    expect(bounded.facets.at(0)?.otherCount).toBe(5);
    expect(computeGridFacets(rows, request(["title"]), catalog, createMemoryGridWarnings(), -1).facets.at(0)?.otherCount).toBe(4);
  });

  it("leaves out, with a warning, a field the catalogue lacks and a facet whose filter it cannot plan", () => {
    const warnings = createMemoryGridWarnings();
    const orphan: GridFilterGroup = {
      kind: "group",
      combinator: "and",
      children: [{ kind: "condition", field: "ghost", operator: "isEmpty" }],
    };
    expect(computeGridFacets(rows, request(["ghost", "status"], orphan), catalog, warnings)).toEqual({ facets: [] });
    expect(warnings.list().map((warning) => warning.code)).toEqual(["filter-without-column", "query-invalid"]);
  });

  it("gives an answer the contract accepts, and counts every row once in a single-valued facet", () => {
    fc.assert(
      fc.property(fc.array(sampleRowArbitrary, { maxLength: 40 }), (sample) => {
        const response = computeGridFacets(sample, request(["status", "done"]), catalog, createMemoryGridWarnings());
        expect(GridFacetsSchema.safeParse(response).success).toBe(true);
        for (const facet of response.facets) {
          expect(facet.values.reduce((sum, entry) => sum + entry.count, 0) + facet.otherCount).toBe(sample.length);
        }
      }),
    );
  });
});
