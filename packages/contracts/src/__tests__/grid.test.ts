import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import {
  GRID_FILTER_MAX_CHILDREN,
  GRID_FILTER_MAX_CONDITIONS,
  GRID_FILTER_MAX_DEPTH,
  GRID_MAX_GROUPING,
  GRID_MAX_PAGE_SIZE,
  GRID_MAX_PARENT_ID_LENGTH,
  GRID_MAX_SEARCH_LENGTH,
  GRID_MAX_SET_VALUES,
  GRID_MAX_SORTS,
  GridFieldSchema,
  type GridFilterCondition,
  GridFilterConditionSchema,
  type GridFilterGroup,
  GridFilterGroupSchema,
  type GridPage,
  GridPageSchema,
  GridPaginationSchema,
  type GridQuery,
  GridQuerySchema,
  GridTreeQuerySchema,
  GridMatchSchema,
  GridSortSchema,
  item,
} from "../index.js";

const condition: GridFilterCondition = { kind: "condition", field: "status", operator: "eq", value: "ACTIVE" };

/** A group that nests `levels` groups, the innermost holding one condition. */
function nested(levels: number): GridFilterGroup {
  let group: GridFilterGroup = {
    kind: "group",
    combinator: "and",
    children: [{ kind: "condition", field: "a", operator: "isEmpty" }],
  };
  for (let level = 1; level < levels; level += 1) {
    group = { kind: "group", combinator: "or", children: [group] };
  }
  return group;
}

const query: GridQuery = {
  sorting: [{ field: "revenue", direction: "desc", nulls: "last" }],
  filter: {
    kind: "group",
    combinator: "or",
    children: [
      {
        kind: "group",
        combinator: "and",
        children: [condition, { kind: "condition", field: "revenue", operator: "gt", value: 10_000 }],
      },
      {
        kind: "group",
        combinator: "and",
        children: [
          { kind: "condition", field: "region", operator: "eq", value: "APAC" },
          { kind: "condition", field: "createdAt", operator: "gte", value: 1_767_225_600_000 },
        ],
      },
    ],
  },
  search: "",
  pagination: { kind: "offset", pageIndex: 0, pageSize: 25 },
  grouping: [],
};

describe("GridFieldSchema", () => {
  it("accepts a column id with dots, dashes and underscores", () => {
    expect(GridFieldSchema.parse("customer.first_name-2")).toBe("customer.first_name-2");
  });

  it.each(["", "1st", "has space", "a".repeat(129), "__proto__", "constructor", "prototype"])("refuses %j", (field: string) => {
    expect(GridFieldSchema.safeParse(field).success).toBe(false);
  });
});

describe("GridSortSchema", () => {
  it("states the direction and the order of empty values", () => {
    expect(GridSortSchema.parse({ field: "title", direction: "asc", nulls: "first" })).toEqual({
      field: "title",
      direction: "asc",
      nulls: "first",
    });
  });

  it("refuses a sort without an explicit null order", () => {
    expect(GridSortSchema.safeParse({ field: "title", direction: "asc" }).success).toBe(false);
  });
});

describe("GridFilterConditionSchema", () => {
  it.each([
    { operator: "eq", value: "ACTIVE" },
    { operator: "neq", value: 3 },
    { operator: "eq", value: true },
    { operator: "lt", value: 1_767_225_600_000 },
    { operator: "lte", value: "2027-01-01" },
    { operator: "gt", value: -2.5 },
    { operator: "gte", value: 0 },
    { operator: "contains", value: "milk" },
    { operator: "notContains", value: "milk" },
    { operator: "startsWith", value: "Bu" },
    { operator: "endsWith", value: "ilk" },
    { operator: "in", values: ["a", 2] },
    { operator: "notIn", values: ["a"] },
    { operator: "between", from: 1, to: 10 },
    { operator: "between", from: "2027-01-01", to: "2027-01-31" },
    { operator: "between", from: -5, to: -3 },
  ])("accepts $operator with its value", (operands) => {
    expect(GridFilterConditionSchema.safeParse({ kind: "condition", field: "f", ...operands }).success).toBe(true);
  });

  it.each(["isEmpty", "isNotEmpty"])("accepts %s with no value", (operator: string) => {
    expect(GridFilterConditionSchema.parse({ kind: "condition", field: "f", operator })).toEqual({
      kind: "condition",
      field: "f",
      operator,
    });
  });

  it.each([
    { operator: "contains", value: 3 },
    { operator: "contains", value: "" },
    { operator: "gt", value: true },
    { operator: "eq", value: Number.NaN },
    { operator: "eq", value: Number.POSITIVE_INFINITY },
    { operator: "eq", value: null },
    { operator: "in", values: [] },
    { operator: "in", values: Array.from({ length: GRID_MAX_SET_VALUES + 1 }, (_: undefined, index: number): number => index) },
    { operator: "between", from: 10, to: 1 },
    { operator: "between", from: -3, to: -5 },
    { operator: "between", from: 1, to: "2027-01-01" },
    { operator: "between", from: "2027-02-01", to: "2027-01-01" },
    { operator: "isEmpty", value: "x" },
    { operator: "matches", value: ".*" },
  ])("refuses $operator with a value that does not fit", (operands) => {
    expect(GridFilterConditionSchema.safeParse({ kind: "condition", field: "f", ...operands }).success).toBe(false);
  });
});

describe("GridFilterGroupSchema", () => {
  it("accepts the expression of spec §5.3", () => {
    expect(GridFilterGroupSchema.parse(query.filter)).toEqual(query.filter);
  });

  it(`accepts groups nested ${GRID_FILTER_MAX_DEPTH} deep`, () => {
    expect(GridFilterGroupSchema.safeParse(nested(GRID_FILTER_MAX_DEPTH)).success).toBe(true);
  });

  it("refuses one level more, and stops there however deep the input goes", () => {
    expect(GridFilterGroupSchema.safeParse(nested(GRID_FILTER_MAX_DEPTH + 1)).success).toBe(false);
    expect(GridFilterGroupSchema.safeParse(nested(5_000)).success).toBe(false);
  });

  it("refuses an empty group and one with too many children", () => {
    expect(GridFilterGroupSchema.safeParse({ kind: "group", combinator: "and", children: [] }).success).toBe(false);
    const children = Array.from({ length: GRID_FILTER_MAX_CHILDREN + 1 }, () => condition);
    expect(GridFilterGroupSchema.safeParse({ kind: "group", combinator: "and", children }).success).toBe(false);
  });

  it(`refuses more than ${GRID_FILTER_MAX_CONDITIONS} conditions in all`, () => {
    const full = {
      kind: "group",
      combinator: "and",
      children: Array.from({ length: GRID_FILTER_MAX_CHILDREN }, () => condition),
    };
    const groups = Math.ceil(GRID_FILTER_MAX_CONDITIONS / GRID_FILTER_MAX_CHILDREN) + 1;
    const tree = { kind: "group", combinator: "or", children: Array.from({ length: groups }, () => full) };
    const result = GridFilterGroupSchema.safeParse(tree);
    expect(result.success).toBe(false);
    expect(result.error?.issues.at(0)?.message).toBe(`A filter has at most ${GRID_FILTER_MAX_CONDITIONS} conditions`);
  });

  it("refuses an unknown combinator and extra keys", () => {
    expect(GridFilterGroupSchema.safeParse({ kind: "group", combinator: "xor", children: [condition] }).success).toBe(false);
    expect(GridFilterGroupSchema.safeParse({ kind: "group", combinator: "and", children: [condition], sql: "1=1" }).success).toBe(
      false,
    );
  });
});

describe("GridPaginationSchema", () => {
  it("reads offset pages and cursor pages", () => {
    expect(GridPaginationSchema.parse({ kind: "offset", pageIndex: 2, pageSize: 50 })).toEqual({
      kind: "offset",
      pageIndex: 2,
      pageSize: 50,
    });
    expect(GridPaginationSchema.parse({ kind: "cursor", cursor: null, pageSize: 50 })).toEqual({
      kind: "cursor",
      cursor: null,
      pageSize: 50,
    });
  });

  it("refuses a page size out of range and a negative page", () => {
    expect(GridPaginationSchema.safeParse({ kind: "offset", pageIndex: 0, pageSize: GRID_MAX_PAGE_SIZE + 1 }).success).toBe(
      false,
    );
    expect(GridPaginationSchema.safeParse({ kind: "offset", pageIndex: -1, pageSize: 10 }).success).toBe(false);
    expect(GridPaginationSchema.safeParse({ kind: "cursor", cursor: "", pageSize: 10 }).success).toBe(false);
  });
});

describe("GridQuerySchema", () => {
  it("accepts a full query", () => {
    expect(GridQuerySchema.parse(query)).toEqual(query);
  });

  it("accepts a query with no filter", () => {
    expect(GridQuerySchema.parse({ ...query, filter: null }).filter).toBeNull();
  });

  it("sorts and groups each column once", () => {
    const twice = { field: "revenue", direction: "asc", nulls: "first" };
    expect(GridQuerySchema.safeParse({ ...query, sorting: [...query.sorting, twice] }).success).toBe(false);
    expect(GridQuerySchema.safeParse({ ...query, grouping: ["region", "region"] }).success).toBe(false);
  });

  it("bounds every list and the search", () => {
    const sorts = Array.from({ length: GRID_MAX_SORTS + 1 }, (_: undefined, index: number) => ({
      field: `f${index}`,
      direction: "asc",
      nulls: "last",
    }));
    expect(GridQuerySchema.safeParse({ ...query, sorting: sorts }).success).toBe(false);
    const grouping = Array.from({ length: GRID_MAX_GROUPING + 1 }, (_: undefined, index: number): string => `g${index}`);
    expect(GridQuerySchema.safeParse({ ...query, grouping }).success).toBe(false);
    expect(GridQuerySchema.safeParse({ ...query, search: "x".repeat(GRID_MAX_SEARCH_LENGTH + 1) }).success).toBe(false);
  });

  it("refuses a query that leaves a part out", () => {
    const { grouping: _grouping, ...partial } = query;
    expect(GridQuerySchema.safeParse(partial).success).toBe(false);
  });
});

describe("GridPageSchema", () => {
  const Row = z.strictObject({ id: z.string() });
  const PageOfRows = GridPageSchema(Row);

  it("reads a page with a known total, and one whose total is unknown", () => {
    const page: GridPage<{ id: string }> = { rows: [{ id: "a" }], total: 1, nextCursor: null };
    expect(PageOfRows.parse(page)).toEqual(page);
    expect(PageOfRows.parse({ rows: [], total: null, nextCursor: "next" })).toEqual({
      rows: [],
      total: null,
      nextCursor: "next",
    });
  });

  it("checks every row with the endpoint's schema", () => {
    expect(PageOfRows.safeParse({ rows: [{ id: 1 }], total: 1, nextCursor: null }).success).toBe(false);
  });

  it("refuses a total smaller than the rows it carries, and a page larger than the bound", () => {
    expect(PageOfRows.safeParse({ rows: [{ id: "a" }, { id: "b" }], total: 1, nextCursor: null }).success).toBe(false);
    const rows = Array.from({ length: GRID_MAX_PAGE_SIZE + 1 }, (_: undefined, index: number) => ({ id: String(index) }));
    expect(PageOfRows.safeParse({ rows, total: null, nextCursor: null }).success).toBe(false);
  });

  it("reads a page of tree rows with one node per row, and refuses nodes that do not line up with the rows", () => {
    const tree = [{ childCount: 2, matched: false }];
    expect(PageOfRows.parse({ rows: [{ id: "a" }], total: 1, nextCursor: null, tree }).tree).toEqual(tree);
    expect(PageOfRows.safeParse({ rows: [], total: 0, nextCursor: null, tree }).success).toBe(false);
    expect(
      PageOfRows.safeParse({ rows: [{ id: "a" }], total: 1, nextCursor: null, tree: [{ childCount: -1, matched: true }] })
        .success,
    ).toBe(false);
  });
});

describe("GridTreeQuerySchema", () => {
  const topLevel = {
    sorting: [],
    filter: null,
    search: "",
    pagination: { kind: "offset", pageIndex: 0, pageSize: 50 },
    grouping: [],
  };

  it("asks for the top level without a parent or with null, and for one parent's rows by its id", () => {
    expect(GridTreeQuerySchema.parse(topLevel)).toEqual(topLevel);
    expect(GridTreeQuerySchema.parse({ ...topLevel, parentId: null }).parentId).toBeNull();
    expect(GridTreeQuerySchema.parse({ ...topLevel, parentId: "region-north" }).parentId).toBe("region-north");
  });

  it("keeps the matching rows' paths or their whole subtrees, as treeMatch says, in a query and in a match", () => {
    expect(GridTreeQuerySchema.parse({ ...topLevel, treeMatch: "subtree" }).treeMatch).toBe("subtree");
    expect(GridTreeQuerySchema.safeParse({ ...topLevel, treeMatch: "all" }).success).toBe(false);
    expect(GridMatchSchema.parse({ filter: null, search: "", treeMatch: "path" })).toEqual({
      filter: null,
      search: "",
      treeMatch: "path",
    });
    expect(GridMatchSchema.parse({ filter: null, search: "" })).not.toHaveProperty("treeMatch");
  });

  it("refuses an empty parent id and one longer than the bound", () => {
    expect(GridTreeQuerySchema.safeParse({ ...topLevel, parentId: "" }).success).toBe(false);
    expect(GridTreeQuerySchema.safeParse({ ...topLevel, parentId: "x".repeat(GRID_MAX_PARENT_ID_LENGTH + 1) }).success).toBe(
      false,
    );
  });
});

describe("GridPageSchema as an endpoint's output", () => {
  const Output = item(GridPageSchema(z.strictObject({ id: z.string() })));

  it("puts the envelope on a page and takes it off again", () => {
    const page: GridPage<{ id: string }> = { rows: [{ id: "a" }], total: 1, nextCursor: null };
    const wire = z.encode(Output.schema, page);

    expect(wire).toEqual({ success: true, data: page, meta: {} });
    expect(Output.schema.parse(wire)).toEqual(page);
  });
});
