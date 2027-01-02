import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import {
  countGridAnalyticsNodes,
  GRID_MAX_ANALYTICS_LEVELS,
  GRID_MAX_ANALYTICS_NODES,
  GRID_MAX_EXPANDED_GROUPS,
  GRID_MAX_GROUP_FILTERS,
  GRID_MAX_GROUP_PAGE_SIZE,
  GRID_MAX_GROUP_SORTS,
  GRID_MAX_PIVOT_GROUPS,
  GRID_MAX_TOP_PAGE_INDEX,
  type GridAnalyticsChildren,
  type GridAnalyticsGroupRow,
  type GridAnalyticsGroupsRequest,
  GridAnalyticsGroupsRequestSchema,
  type GridAnalyticsGroupsResult,
  GridAnalyticsGroupsResultSchema,
  type GridAnalyticsPivotRequest,
  GridAnalyticsPivotRequestSchema,
  type GridAnalyticsPivotResult,
  GridAnalyticsRequestSchema,
  GridAnalyticsResultSchema,
  type GridGroupKey,
  item,
} from "../index.js";

const RowSchema = z.strictObject({ id: z.string() });
type Row = z.infer<typeof RowSchema>;

const north: GridGroupKey = { kind: "value", value: "North" };

const request: GridAnalyticsGroupsRequest = {
  kind: "groups",
  match: { filter: null, search: "" },
  levels: [
    {
      field: "region",
      sort: [{ by: "aggregate", measure: "revenue", aggregator: "sum", direction: "desc", nulls: "last" }],
    },
    {
      field: "status",
      sort: [
        { by: "rowCount", direction: "desc" },
        { by: "key", direction: "asc", nulls: "first" },
      ],
    },
  ],
  measures: [{ id: "revenue", field: "amount", aggregations: ["sum", "average"], scale: 2, rounding: "half-even" }],
  rowSorting: [{ field: "amount", direction: "desc", nulls: "last" }],
  grandTotal: true,
  expansion: { default: "collapsed", except: [[north]] },
  pageSizes: [50, 50, 100],
  groupPageSizes: [{ path: [north], pageSize: 100 }],
  cursors: [{ path: [north], cursor: "abc" }],
};

const pivot: GridAnalyticsPivotRequest = {
  kind: "pivot",
  match: { filter: null, search: "" },
  groupBy: [{ field: "region", sort: { by: "aggregate", measure: "revenue", aggregator: "sum", direction: "desc" } }],
  pivotBy: [{ field: "quarter" }],
  measures: [{ id: "revenue", field: "amount", aggregations: [{ aggregator: "sum" }] }],
  totals: { subtotals: true, grand: true },
  maxGroups: 1000,
};

/** A group row at `depth` with `children`. */
function groupRow(depth: number, children: GridAnalyticsChildren<Row> | null): GridAnalyticsGroupRow<Row> {
  return {
    key: north,
    path: Array.from({ length: depth + 1 }, (): GridGroupKey => north),
    conditions: [{ kind: "condition", field: "region", operator: "eq", value: "North" }],
    rowCount: 2,
    childCount: 1,
    aggregates: [{ measure: "revenue", aggregator: "sum", value: { kind: "money", currency: "MYR", minor: "1250" } }],
    children,
  };
}

/** A grouped answer whose top level holds `children`. */
function answer(children: GridAnalyticsChildren<Row>): GridAnalyticsGroupsResult<Row> {
  return { kind: "groups", rowCount: 2, childCount: 1, total: { aggregates: [] }, idField: "id", children };
}

/** A chain of open groups `levels` deep, with one record at the bottom. */
function chain(levels: number): GridAnalyticsChildren<Row> {
  let children: GridAnalyticsChildren<Row> = { kind: "rows", rows: [{ id: "a" }], nextCursor: null };
  for (let depth = levels - 1; depth >= 0; depth -= 1) {
    children = { kind: "groups", groups: [groupRow(depth, children)], nextCursor: null };
  }
  return children;
}

describe("a grouped view's request", () => {
  it("reads a request with levels, sorts, measures, expansion, pages and cursors", () => {
    expect(GridAnalyticsGroupsRequestSchema.parse(request)).toEqual(request);
    expect(GridAnalyticsRequestSchema.parse(request)).toEqual(request);
  });

  it("refuses a field grouped twice, two measures with one id, and a sort by a measure it lacks", () => {
    const [level] = request.levels;
    expect(GridAnalyticsGroupsRequestSchema.safeParse({ ...request, levels: [level, level] }).success).toBe(false);
    const [measure] = request.measures;
    expect(GridAnalyticsGroupsRequestSchema.safeParse({ ...request, measures: [measure, measure] }).success).toBe(false);
    expect(GridAnalyticsGroupsRequestSchema.safeParse({ ...request, measures: [] }).success).toBe(false);
  });

  it("refuses two cursors or page sizes for one group, and an aggregation asked for twice", () => {
    const cursor = { path: [north], cursor: "abc" };
    expect(GridAnalyticsGroupsRequestSchema.safeParse({ ...request, cursors: [cursor, cursor] }).success).toBe(false);
    const size = { path: [north], pageSize: 10 };
    expect(GridAnalyticsGroupsRequestSchema.safeParse({ ...request, groupPageSizes: [size, size] }).success).toBe(false);
    const measure = { id: "revenue", field: "amount", aggregations: ["sum", "sum"], scale: 2, rounding: "half-even" };
    expect(GridAnalyticsGroupsRequestSchema.safeParse({ ...request, measures: [measure] }).success).toBe(false);
  });

  it("reads a numbered page of the top level for a pager, bounded, and refuses a cursor of the top level beside it", () => {
    const paged = { ...request, cursors: [], topPage: { pageIndex: 2 } };
    expect(GridAnalyticsGroupsRequestSchema.parse(paged).topPage).toEqual({ pageIndex: 2 });
    expect(GridAnalyticsGroupsRequestSchema.safeParse({ ...paged, topPage: { pageIndex: -1 } }).success).toBe(false);
    const past = { pageIndex: GRID_MAX_TOP_PAGE_INDEX + 1 };
    expect(GridAnalyticsGroupsRequestSchema.safeParse({ ...paged, topPage: past }).success).toBe(false);
    expect(GridAnalyticsGroupsRequestSchema.safeParse({ ...paged, cursors: [{ path: [], cursor: "x" }] }).success).toBe(false);
    expect(GridAnalyticsGroupsRequestSchema.safeParse({ ...paged, cursors: [{ path: [north], cursor: "x" }] }).success).toBe(
      true,
    );
  });

  it("bounds the levels, the sort keys, the expansion and the page sizes", () => {
    const levels = Array.from({ length: GRID_MAX_ANALYTICS_LEVELS + 1 }, (_, index: number) => ({
      field: `f${String(index)}`,
      sort: [],
    }));
    expect(GridAnalyticsGroupsRequestSchema.safeParse({ ...request, levels, measures: [] }).success).toBe(false);
    const sorts = Array.from({ length: GRID_MAX_GROUP_SORTS + 1 }, () => ({ by: "rowCount", direction: "asc" }));
    expect(GridAnalyticsGroupsRequestSchema.safeParse({ ...request, levels: [{ field: "a", sort: sorts }] }).success).toBe(false);
    const except = Array.from({ length: GRID_MAX_EXPANDED_GROUPS + 1 }, () => [north]);
    expect(GridAnalyticsGroupsRequestSchema.safeParse({ ...request, expansion: { default: "expanded", except } }).success).toBe(
      false,
    );
    expect(GridAnalyticsGroupsRequestSchema.safeParse({ ...request, pageSizes: [] }).success).toBe(false);
    expect(GridAnalyticsGroupsRequestSchema.safeParse({ ...request, pageSizes: [GRID_MAX_GROUP_PAGE_SIZE + 1] }).success).toBe(
      false,
    );
  });

  it("refuses an aggregation the server does not compute, and an expanded group with an empty path", () => {
    const measure = { id: "revenue", field: "amount", aggregations: ["mode"], scale: 2, rounding: "half-even" };
    expect(GridAnalyticsGroupsRequestSchema.safeParse({ ...request, measures: [measure] }).success).toBe(false);
    const expansion = { default: "collapsed", except: [[]] };
    expect(GridAnalyticsGroupsRequestSchema.safeParse({ ...request, expansion }).success).toBe(false);
  });

  it("takes a median, and a weighted average only with the field that weighs each row", () => {
    const measure = {
      id: "revenue",
      field: "amount",
      aggregations: ["median", "weightedAverage"],
      scale: 2,
      rounding: "half-even",
    };
    const weighed = GridAnalyticsGroupsRequestSchema.safeParse({ ...request, measures: [{ ...measure, weightField: "units" }] });
    expect(weighed.success).toBe(true);
    const bare = GridAnalyticsGroupsRequestSchema.safeParse({ ...request, measures: [measure] });
    expect(bare.error?.issues.map(({ path, message }) => [path.join("."), message])).toEqual([
      ["measures.0.weightField", "A weighted average needs the field that weighs each row"],
    ]);
  });

  it("takes a cursor for the top level, whose path is empty", () => {
    const cursors = [{ path: [], cursor: "x" }];
    expect(GridAnalyticsGroupsRequestSchema.parse({ ...request, cursors }).cursors).toEqual(cursors);
  });

  it("reads group filters and a percentage of the parent's total", () => {
    const having: GridAnalyticsGroupsRequest["having"] = [
      { depth: 1, measure: "revenue", aggregator: "sum", operator: "gte", value: "1500.5" },
    ];
    const measures: GridAnalyticsGroupsRequest["measures"] = [
      {
        id: "revenue",
        field: "amount",
        aggregations: ["sum", "percentOfTotal"],
        scale: 4,
        rounding: "half-even",
        percentOf: "parent",
      },
    ];
    const parsed = GridAnalyticsGroupsRequestSchema.parse({ ...request, measures, having });
    expect(parsed.having).toEqual(having);
    expect(parsed.measures.at(0)?.percentOf).toBe("parent");
  });

  it("refuses a group filter on a level or aggregate it lacks, a value that is not decimal text, and too many", () => {
    const filter = { depth: 0, measure: "revenue", aggregator: "sum", operator: "gt", value: "10" };
    const parse = (having: readonly object[]): boolean =>
      GridAnalyticsGroupsRequestSchema.safeParse({ ...request, having }).success;
    expect(parse([filter])).toBe(true);
    expect(parse([{ ...filter, depth: 2 }])).toBe(false);
    expect(parse([{ ...filter, measure: "cost" }])).toBe(false);
    expect(parse([{ ...filter, aggregator: "max" }])).toBe(false);
    expect(parse([{ ...filter, operator: "like" }])).toBe(false);
    for (const value of [10, "1e3", "01", "", { minor: "10" }, ["10"], null]) expect(parse([{ ...filter, value }])).toBe(false);
    expect(parse(Array.from({ length: GRID_MAX_GROUP_FILTERS + 1 }, () => filter))).toBe(false);
    expect(
      GridAnalyticsGroupsRequestSchema.safeParse({
        ...request,
        measures: [{ id: "revenue", field: "amount", aggregations: ["sum"], scale: 2, rounding: "half-even", percentOf: "row" }],
      }).success,
    ).toBe(false);
  });
});

describe("a pivot's request", () => {
  it("reads a pivot with every part stated", () => {
    expect(GridAnalyticsPivotRequestSchema.parse(pivot)).toEqual(pivot);
    expect(GridAnalyticsRequestSchema.parse(pivot)).toEqual(pivot);
  });

  it("refuses a field in two dimensions, two measures with one id, and too many groups", () => {
    expect(GridAnalyticsPivotRequestSchema.safeParse({ ...pivot, pivotBy: [{ field: "region" }] }).success).toBe(false);
    const [measure] = pivot.measures;
    expect(GridAnalyticsPivotRequestSchema.safeParse({ ...pivot, measures: [measure, measure] }).success).toBe(false);
    expect(GridAnalyticsPivotRequestSchema.safeParse({ ...pivot, maxGroups: GRID_MAX_PIVOT_GROUPS + 1 }).success).toBe(false);
  });

  it("reads value filters on the row levels and a column scope, and refuses what they cannot name", () => {
    const filter = { depth: 0, measure: "revenue", aggregator: "sum", operator: "gte", value: "5" };
    const filtered = {
      ...pivot,
      valueFilters: { levels: [{ field: "region" }], filters: [filter] },
      columnScope: { fields: ["quarter"], paths: [[{ kind: "value", value: "Q2" }]] },
    };
    expect(GridAnalyticsPivotRequestSchema.parse(filtered)).toEqual(filtered);
    const deep = { ...filtered, valueFilters: { levels: [{ field: "region" }], filters: [{ ...filter, depth: 1 }] } };
    expect(GridAnalyticsPivotRequestSchema.safeParse(deep).success).toBe(false);
    const unknown = { ...filtered, valueFilters: { levels: [{ field: "region" }], filters: [{ ...filter, aggregator: "max" }] } };
    expect(GridAnalyticsPivotRequestSchema.safeParse(unknown).success).toBe(false);
    const tooDeep = { ...filtered, columnScope: { fields: ["quarter"], paths: [[{ kind: "null" }, { kind: "null" }]] } };
    expect(GridAnalyticsPivotRequestSchema.safeParse(tooDeep).success).toBe(false);
  });
});

describe("a grouped view's answer", () => {
  const schema = GridAnalyticsGroupsResultSchema(RowSchema);

  it("reads a tree of open groups down to their records, and encodes it as an item", () => {
    const tree = answer(chain(2));
    expect(schema.parse(tree)).toEqual(tree);
    const output = item(schema);
    expect(output.schema.parse(z.encode(output.schema, tree))).toEqual(tree);
  });

  it("reads the groups the group filters hid, and refuses a count that is not whole", () => {
    const tree = { ...answer(chain(1)), hidden: { groups: 2, rows: 7 } };
    expect(schema.parse(tree)).toEqual(tree);
    expect(schema.safeParse({ ...tree, hidden: { groups: 1.5, rows: 7 } }).success).toBe(false);
  });

  it("reads closed groups and records with no level", () => {
    const closed = answer({ kind: "groups", groups: [groupRow(0, null)], nextCursor: "next" });
    expect(schema.parse(closed)).toEqual(closed);
    const flat = answer({ kind: "rows", rows: [{ id: "a" }], nextCursor: null });
    expect(GridAnalyticsResultSchema(RowSchema).parse(flat)).toEqual(flat);
  });

  it("refuses a group whose path is not as deep as its place, and groups below the deepest level", () => {
    const shallow = answer({ kind: "groups", groups: [groupRow(1, null)], nextCursor: null });
    expect(schema.safeParse(shallow).success).toBe(false);
    expect(schema.safeParse(answer(chain(GRID_MAX_ANALYTICS_LEVELS))).success).toBe(true);
    expect(schema.safeParse(answer(chain(GRID_MAX_ANALYTICS_LEVELS + 1))).success).toBe(false);
  });

  it("refuses an answer with more nodes than the bound, and floats in aggregates", () => {
    const rows = Array.from({ length: GRID_MAX_GROUP_PAGE_SIZE }, (): Row => ({ id: "a" }));
    const full = (): GridAnalyticsGroupRow<Row> => groupRow(0, { kind: "rows", rows, nextCursor: null });
    const groups = Array.from({ length: Math.ceil(GRID_MAX_ANALYTICS_NODES / GRID_MAX_GROUP_PAGE_SIZE) }, full);
    expect(schema.safeParse(answer({ kind: "groups", groups, nextCursor: null })).success).toBe(false);
    const tree = answer({ kind: "groups", groups: [groupRow(0, null)], nextCursor: null });
    const float = { measure: "a", aggregator: "sum", value: { kind: "decimal", value: 1.5 } };
    const bad = { ...tree, children: { ...tree.children, groups: [{ ...groupRow(0, null), aggregates: [float] }] } };
    expect(schema.safeParse(bad).success).toBe(false);
  });

  it("counts the group rows and records of a page at every depth", () => {
    expect(countGridAnalyticsNodes<Row>(null)).toBe(0);
    expect(countGridAnalyticsNodes(chain(2))).toBe(3);
  });
});

describe("a pivot's answer", () => {
  it("reads groups by row and column path, the total and the truncation", () => {
    const result: GridAnalyticsPivotResult = {
      kind: "pivot",
      groups: [{ path: [north], columnPath: [{ kind: "null" }], rowCount: 1, aggregates: [] }],
      total: { rowCount: 1, aggregates: [] },
      truncated: { hiddenGroups: 2, hiddenRows: 5 },
    };
    expect(GridAnalyticsResultSchema(RowSchema).parse(result)).toEqual(result);
    expect(GridAnalyticsResultSchema(RowSchema).safeParse({ ...result, truncated: undefined }).success).toBe(false);
    const filtered = { ...result, hidden: { rowCount: 3 } };
    expect(GridAnalyticsResultSchema(RowSchema).parse(filtered)).toEqual(filtered);
  });
});
