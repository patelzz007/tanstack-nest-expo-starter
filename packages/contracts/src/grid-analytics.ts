// The wire contract of a grid's analytics (#51, round 2): grouping, aggregation, totals and pivoting, computed by the
// server. A grid never groups or aggregates in the browser. It sends what it shows, and the server answers with
// exactly that:
//
// - the grouping levels, outermost first, each with its group order (by key, by row count or by any aggregate,
//   several keys deep);
// - the measures and their aggregations;
// - which groups are open;
// - a page size per depth, and a cursor for any group whose next page it wants.
//
// The answer is the tree of group rows the grid draws. Each group row carries:
// - its key and its path;
// - the filter conditions that match its rows, so a grid can select a whole group by query;
// - its row count, its aggregates and its number of children;
// - when open, one page of its children and the cursor of the next.
//
// A pivot sends the rows, columns and measures of a `GridAggregateRequest` and gets its groups back.
//
// The wire carries no floats. Decimals and minor units travel as exact text (`AggregateValueWireSchema`). Every
// list, level and payload is bounded by a `GRID_MAX_*` constant, so a hostile request is refused before it costs
// anything (SECURITY.md).
//
// The schemas have no defaults and no transforms: a value has the same type before and after parsing, so an endpoint
// can answer with `item(…)`, which encodes both ways.

import { z } from "zod";

import {
  AggregateEntryWireSchema,
  type AggregateEntryWire,
  AggregatorIdSchema,
  DecimalWireSchema,
  GRID_DECIMAL_MAX_SCALE,
  GRID_MAX_GROUPING,
  GridFieldSchema,
  type GridFilterCondition,
  GridFilterConditionSchema,
  GridMatchSchema,
  GridNullOrderSchema,
  GridQuerySchema,
  GridRoundingModeSchema,
  GridSortDirectionSchema,
  GroupKeySchema,
} from "./grid.js";
import { CursorSchema } from "./pagination.js";

/** How many grouping levels an analytics request may have: those of a grid query. */
export const GRID_MAX_ANALYTICS_LEVELS = GRID_MAX_GROUPING;
/** How many measures one request may aggregate. */
export const GRID_MAX_ANALYTICS_MEASURES = 16;
/** How many sort keys order one level's groups. */
export const GRID_MAX_GROUP_SORTS = 4;
/** How many groups may differ from the expansion's default (opened in a collapsed tree, or closed in an open one). */
export const GRID_MAX_EXPANDED_GROUPS = 500;
/** The most children one page of a group may hold: groups, or rows at the deepest level. */
export const GRID_MAX_GROUP_PAGE_SIZE = 500;
/** How many groups may ask for a page after a cursor in one request. */
export const GRID_MAX_GROUP_CURSORS = 100;
/** The last page of top-level groups a pager may ask for, counted from 0. */
export const GRID_MAX_TOP_PAGE_INDEX = 10_000;
/** The most group rows and records one answer may hold, at every depth together. */
export const GRID_MAX_ANALYTICS_NODES = 5000;
/** The most groups a pivot answer may hold. */
export const GRID_MAX_PIVOT_GROUPS = 10_000;
/** The most column paths one pivot may spread across. Groups beyond them are left out and counted as truncated. */
export const GRID_MAX_PIVOT_COLUMNS = 200;
/** How many group filters (`having`) one grouped view may have. */
export const GRID_MAX_GROUP_FILTERS = 50;

/**
 * The aggregations a server computes, by name: a grid names one, it never sends code. Money sums, averages and extremes
 * stay in exact minor units. `percentOfTotal` is a group's sum as a share of a base sum (0.25 is 25%), rounded to the
 * measure's `scale`: the grand total's, or the parent group's (`percentOf`). `median` is the middle value (the
 * average of the two middle ones for an even count); `weightedAverage` weighs each value by the measure's
 * `weightField` on the same row, a row missing either left out. Both round as an average does.
 */
export const GRID_ANALYTICS_AGGREGATORS: readonly [
  "sum",
  "average",
  "min",
  "max",
  "count",
  "distinctCount",
  "percentOfTotal",
  "median",
  "weightedAverage",
] = ["sum", "average", "min", "max", "count", "distinctCount", "percentOfTotal", "median", "weightedAverage"];
export const GridAnalyticsAggregatorSchema = z.enum(GRID_ANALYTICS_AGGREGATORS);
export type GridAnalyticsAggregator = z.infer<typeof GridAnalyticsAggregatorSchema>;

/** Whether no string occurs twice. */
function isDistinct(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

/**
 * One measure: a field the server's catalog lets it aggregate, and the aggregations each group shows. Whether the field
 * is money, and in which currency, is the catalog's to say, never the request's. An average is rounded to `scale`
 * decimal places with `rounding`; money is always rounded to a whole minor unit. A `percentOfTotal` divides by the grand
 * total's sum, or with `percentOf: "parent"` by the sum of the group's parent (the grand total's for a top-level group).
 * A `weightedAverage` needs `weightField`, a number or money field of the catalog that weighs each row.
 */
export const GridAnalyticsMeasureSchema = z
  .strictObject({
    id: GridFieldSchema,
    field: GridFieldSchema,
    aggregations: z
      .array(GridAnalyticsAggregatorSchema)
      .min(1)
      .max(GRID_ANALYTICS_AGGREGATORS.length)
      .refine(isDistinct, { error: "Ask for each aggregation once" }),
    scale: z.number().int().min(0).max(GRID_DECIMAL_MAX_SCALE),
    rounding: GridRoundingModeSchema,
    percentOf: z.enum(["grand", "parent"]).optional(),
    weightField: GridFieldSchema.optional(),
  })
  .refine(({ aggregations, weightField }): boolean => weightField !== undefined || !aggregations.includes("weightedAverage"), {
    error: "A weighted average needs the field that weighs each row",
    path: ["weightField"],
  });
export type GridAnalyticsMeasure = z.infer<typeof GridAnalyticsMeasureSchema>;

/**
 * One key of a level's group order: the group's key, its row count, or one of a measure's aggregates. `nulls` places
 * the empty group (by key) or the groups whose aggregate is empty (by aggregate), whatever the direction.
 */
export const GridGroupSortSchema = z.discriminatedUnion("by", [
  z.strictObject({ by: z.literal("key"), direction: GridSortDirectionSchema, nulls: GridNullOrderSchema }),
  z.strictObject({ by: z.literal("rowCount"), direction: GridSortDirectionSchema }),
  z.strictObject({
    by: z.literal("aggregate"),
    measure: GridFieldSchema,
    aggregator: GridAnalyticsAggregatorSchema,
    direction: GridSortDirectionSchema,
    nulls: GridNullOrderSchema,
  }),
]);
export type GridGroupSort = z.infer<typeof GridGroupSortSchema>;

/** One grouping level: the field, and its group order. With no sort keys, groups go by key, ascending, empty last. */
export const GridAnalyticsLevelSchema = z.strictObject({
  field: GridFieldSchema,
  sort: z.array(GridGroupSortSchema).max(GRID_MAX_GROUP_SORTS),
});
export type GridAnalyticsLevel = z.infer<typeof GridAnalyticsLevelSchema>;

/** A group's place in the tree: its key at each level, outermost first. */
export const GridGroupPathSchema = z.array(GroupKeySchema).min(1).max(GRID_MAX_ANALYTICS_LEVELS);
export type GridGroupPath = z.infer<typeof GridGroupPathSchema>;

/** Which groups are open: every group but `except` (`expanded`), or only `except` (`collapsed`). */
export const GridGroupExpansionSchema = z.strictObject({
  default: z.enum(["expanded", "collapsed"]),
  except: z.array(GridGroupPathSchema).max(GRID_MAX_EXPANDED_GROUPS),
});
export type GridGroupExpansion = z.infer<typeof GridGroupExpansionSchema>;

const GroupPageSizeSchema = z.number().int().min(1).max(GRID_MAX_GROUP_PAGE_SIZE);

/** Where one group's children start: after the `cursor` of an earlier answer. The top level's path is `[]`. */
export const GridGroupCursorSchema = z.strictObject({
  path: z.array(GroupKeySchema).max(GRID_MAX_ANALYTICS_LEVELS),
  cursor: CursorSchema,
});
export type GridGroupCursor = z.infer<typeof GridGroupCursorSchema>;

/** One group's own page size, in place of its depth's: a grid that shows more of one group asks for a larger page. */
export const GridGroupPageSizeSchema = z.strictObject({
  path: z.array(GroupKeySchema).max(GRID_MAX_ANALYTICS_LEVELS),
  pageSize: GroupPageSizeSchema,
});
export type GridGroupPageSize = z.infer<typeof GridGroupPageSizeSchema>;

/** How a group filter compares a group's aggregate with its value. */
export const GridGroupComparisonSchema = z.enum(["eq", "ne", "gt", "gte", "lt", "lte"]);
export type GridGroupComparison = z.infer<typeof GridGroupComparisonSchema>;

/**
 * One group filter (`having`): the groups of level `depth` (0 for the top level) whose aggregate `aggregator` of
 * `measure` fails the comparison with `value` are left out, and counted in the answer's `hidden`. The value is exact
 * decimal text, a scalar: money compares in major units (`"1500.5"` is 1,500.50), a percentage as a fraction
 * (`"0.25"`). An aggregate that is no number (empty, a division by zero, an error) fails every comparison. A hidden
 * group still counts in its parent's rows and aggregates.
 */
export const GridGroupFilterSchema = z.strictObject({
  depth: z
    .number()
    .int()
    .min(0)
    .max(GRID_MAX_ANALYTICS_LEVELS - 1),
  measure: GridFieldSchema,
  aggregator: GridAnalyticsAggregatorSchema,
  operator: GridGroupComparisonSchema,
  value: DecimalWireSchema,
});
export type GridGroupFilter = z.infer<typeof GridGroupFilterSchema>;

/**
 * One page of the top level's children for a pager (#51): the page `pageIndex` (from 0) of `pageSizes[0]` groups, or
 * of records when the view has no levels. The top level then has no cursor to page on.
 */
export const GridTopPageSchema = z.strictObject({
  pageIndex: z.number().int().min(0).max(GRID_MAX_TOP_PAGE_INDEX),
});
export type GridTopPage = z.infer<typeof GridTopPageSchema>;

/** The text of a path, to compare paths. */
function pathText(path: readonly z.infer<typeof GroupKeySchema>[]): string {
  return JSON.stringify(path);
}

/**
 * What a grid's grouped view asks of a server.
 *
 * - `match` says which rows count, with the filter and search of its query.
 * - `rowSorting` orders the records inside the deepest groups, or every record when there are no levels.
 * - `pageSizes` holds one page size per depth: index 0 for the top level's children, the last for the records. A depth
 *   past the list takes the last size. `groupPageSizes` gives one group its own, such as one whose "Show more" was
 *   pressed, so the rest of its depth stays as it is.
 * - `cursors` start a group's page after an earlier answer's cursor, for a reader that pages on.
 * - `topPage` asks for one numbered page of the top level, for a pager; the top level then takes no cursor.
 * - `having` leaves out the groups whose aggregates fail a group filter; none when left out.
 */
export const GridAnalyticsGroupsRequestSchema = z
  .strictObject({
    kind: z.literal("groups"),
    match: GridMatchSchema,
    levels: z.array(GridAnalyticsLevelSchema).max(GRID_MAX_ANALYTICS_LEVELS),
    measures: z.array(GridAnalyticsMeasureSchema).max(GRID_MAX_ANALYTICS_MEASURES),
    rowSorting: GridQuerySchema.shape.sorting,
    grandTotal: z.boolean(),
    expansion: GridGroupExpansionSchema,
    pageSizes: z
      .array(GroupPageSizeSchema)
      .min(1)
      .max(GRID_MAX_ANALYTICS_LEVELS + 1),
    groupPageSizes: z.array(GridGroupPageSizeSchema).max(GRID_MAX_GROUP_CURSORS),
    cursors: z.array(GridGroupCursorSchema).max(GRID_MAX_GROUP_CURSORS),
    topPage: GridTopPageSchema.optional(),
    having: z.array(GridGroupFilterSchema).max(GRID_MAX_GROUP_FILTERS).optional(),
  })
  .refine(({ levels }): boolean => isDistinct(levels.map((level: GridAnalyticsLevel): string => level.field)), {
    error: "Group by each field once",
    path: ["levels"],
  })
  .refine(({ measures }): boolean => isDistinct(measures.map((measure: GridAnalyticsMeasure): string => measure.id)), {
    error: "Two measures share an id",
    path: ["measures"],
  })
  .refine(
    ({ levels, measures }): boolean => {
      const ids = new Set(measures.map((measure: GridAnalyticsMeasure): string => measure.id));
      return levels.every((level: GridAnalyticsLevel): boolean =>
        level.sort.every((sort: GridGroupSort): boolean => sort.by !== "aggregate" || ids.has(sort.measure)),
      );
    },
    { error: "A group order names a measure the request does not aggregate", path: ["levels"] },
  )
  .refine(
    ({ levels, measures, having }): boolean =>
      (having ?? []).every(
        (filter: GridGroupFilter): boolean =>
          filter.depth < levels.length &&
          measures.some(
            (measure: GridAnalyticsMeasure): boolean =>
              measure.id === filter.measure && measure.aggregations.includes(filter.aggregator),
          ),
      ),
    { error: "A group filter names a level or an aggregate the request does not have", path: ["having"] },
  )
  .refine(({ cursors }): boolean => isDistinct(cursors.map((cursor: GridGroupCursor): string => pathText(cursor.path))), {
    error: "Give each group one cursor",
    path: ["cursors"],
  })
  .refine(
    ({ cursors, topPage }): boolean =>
      topPage === undefined || cursors.every((cursor: GridGroupCursor): boolean => cursor.path.length > 0),
    { error: "A numbered page of the top level takes no cursor", path: ["cursors"] },
  )
  .refine(
    ({ groupPageSizes }): boolean => isDistinct(groupPageSizes.map((size: GridGroupPageSize): string => pathText(size.path))),
    { error: "Give each group one page size", path: ["groupPageSizes"] },
  );
export type GridAnalyticsGroupsRequest = z.infer<typeof GridAnalyticsGroupsRequestSchema>;

/** How a pivot dimension's groups are ordered: by key, or by one of a measure's aggregates over each group. */
export const GridPivotSortSchema = z.discriminatedUnion("by", [
  z.strictObject({ by: z.literal("key"), direction: GridSortDirectionSchema, nulls: GridNullOrderSchema }),
  z.strictObject({
    by: z.literal("aggregate"),
    measure: GridFieldSchema,
    aggregator: AggregatorIdSchema,
    direction: GridSortDirectionSchema,
  }),
]);
export type GridPivotSort = z.infer<typeof GridPivotSortSchema>;

/**
 * One measure of a pivot, as `GridAggregateRequest` names it: an aggregator the server lacks gives an error value, as
 * does a `weightedAverage` without its `weightField`.
 */
export const GridPivotMeasureSchema = z.strictObject({
  id: GridFieldSchema,
  field: GridFieldSchema,
  weightField: GridFieldSchema.optional(),
  aggregations: z
    .array(
      z.strictObject({
        aggregator: AggregatorIdSchema,
        scale: z.number().int().min(0).max(GRID_DECIMAL_MAX_SCALE).optional(),
        rounding: GridRoundingModeSchema.optional(),
        percentOf: z.enum(["grand", "parent"]).optional(),
      }),
    )
    .min(1)
    .max(GRID_ANALYTICS_AGGREGATORS.length * 2),
});
export type GridPivotMeasure = z.infer<typeof GridPivotMeasureSchema>;

const PivotDimensionSchema = z.strictObject({ field: GridFieldSchema, sort: GridPivotSortSchema });

/**
 * A pivot's value filters (#51, round 2): the rows are grouped by `levels` (the pivot's row dimensions), and the rows
 * of every group whose aggregates fail a filter of its depth are left out before the pivot is worked out, so they count
 * in no cell and no total; the answer's `hidden` counts them. A filter compares as a grouped view's `having` does.
 */
export const GridPivotValueFiltersSchema = z
  .strictObject({
    levels: z
      .array(z.strictObject({ field: GridFieldSchema }))
      .min(1)
      .max(GRID_MAX_ANALYTICS_LEVELS),
    filters: z.array(GridGroupFilterSchema).min(1).max(GRID_MAX_GROUP_FILTERS),
  })
  .refine(({ levels, filters }): boolean => filters.every((filter: GridGroupFilter): boolean => filter.depth < levels.length), {
    error: "A value filter names a level the pivot does not group by",
    path: ["filters"],
  });
export type GridPivotValueFilters = z.infer<typeof GridPivotValueFiltersSchema>;

/**
 * The column groups a pivot is worked out within (#51, round 2): only the rows whose keys of `fields` (the pivot's
 * column dimensions) start with one of `paths` count. A grid that shows a limited number of columns asks for the rest
 * this way, so the column that holds them carries their exact aggregates.
 */
export const GridPivotColumnScopeSchema = z
  .strictObject({
    fields: z.array(GridFieldSchema).min(1).max(GRID_MAX_ANALYTICS_LEVELS),
    paths: z.array(z.array(GroupKeySchema).min(1).max(GRID_MAX_ANALYTICS_LEVELS)).min(1).max(GRID_MAX_PIVOT_COLUMNS),
  })
  .refine(({ fields, paths }): boolean => paths.every((path): boolean => path.length <= fields.length), {
    error: "A column path is deeper than the fields it is read by",
    path: ["paths"],
  });
export type GridPivotColumnScope = z.infer<typeof GridPivotColumnScopeSchema>;

/**
 * A pivot, computed on the server: the same shape as the `GridAggregateRequest` a grid's pivot plan makes, with every
 * part stated. `groupBy` runs down the side and `pivotBy` across the top. `totals.subtotals` asks for a group at every
 * level, not only the deepest, and `totals.grand` for the total over every matching row. `valueFilters` leave out the
 * rows of row groups whose aggregates fail them, and `columnScope` works the pivot out within some column groups only.
 */
export const GridAnalyticsPivotRequestSchema = z
  .strictObject({
    kind: z.literal("pivot"),
    match: GridMatchSchema,
    groupBy: z.array(PivotDimensionSchema).max(GRID_MAX_ANALYTICS_LEVELS),
    pivotBy: z.array(z.strictObject({ field: GridFieldSchema })).max(GRID_MAX_ANALYTICS_LEVELS),
    measures: z.array(GridPivotMeasureSchema).min(1).max(GRID_MAX_ANALYTICS_MEASURES),
    totals: z.strictObject({ subtotals: z.boolean(), grand: z.boolean() }),
    maxGroups: z.number().int().min(1).max(GRID_MAX_PIVOT_GROUPS),
    valueFilters: GridPivotValueFiltersSchema.optional(),
    columnScope: GridPivotColumnScopeSchema.optional(),
  })
  .refine(({ groupBy, pivotBy }): boolean => isDistinct([...groupBy, ...pivotBy].map(({ field }): string => field)), {
    error: "Use each field in one dimension",
    path: ["groupBy"],
  })
  .refine(({ measures }): boolean => isDistinct(measures.map((measure: GridPivotMeasure): string => measure.id)), {
    error: "Two measures share an id",
    path: ["measures"],
  })
  .refine(
    ({ measures, valueFilters }): boolean =>
      (valueFilters?.filters ?? []).every((filter: GridGroupFilter): boolean =>
        measures.some(
          (measure: GridPivotMeasure): boolean =>
            measure.id === filter.measure &&
            measure.aggregations.some(({ aggregator }): boolean => aggregator === filter.aggregator),
        ),
      ),
    { error: "A value filter names an aggregate the pivot does not compute", path: ["valueFilters"] },
  );
export type GridAnalyticsPivotRequest = z.infer<typeof GridAnalyticsPivotRequestSchema>;

/** What a grid asks of a server's analytics: a grouped view, or a pivot. */
export const GridAnalyticsRequestSchema = z.union([GridAnalyticsGroupsRequestSchema, GridAnalyticsPivotRequestSchema]);
export type GridAnalyticsRequest = z.infer<typeof GridAnalyticsRequestSchema>;

// ─── The answer ──────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * A group key: `null` for no value, `empty` for blank text, or a value's text. The API's filter reads both no value and
 * empty text as empty (`isEmpty`), so it puts both in the `null` group, whose condition is `isEmpty`.
 */
export type GridGroupKey = z.infer<typeof GroupKeySchema>;

const CountSchema = z.number().int().nonnegative();
const AggregatesSchema = z.array(AggregateEntryWireSchema).max(GRID_MAX_ANALYTICS_MEASURES * GRID_ANALYTICS_AGGREGATORS.length);

/** One page of a parent's children: groups of the next level, or the records of a deepest group. */
export type GridAnalyticsChildren<TRow> =
  | { readonly kind: "groups"; readonly groups: readonly GridAnalyticsGroupRow<TRow>[]; readonly nextCursor: string | null }
  | { readonly kind: "rows"; readonly rows: readonly TRow[]; readonly nextCursor: string | null };

/**
 * One group row.
 *
 * - `conditions` match exactly its rows within the request's match, one per level of its path. A grid ANDs them with
 *   its filter to act on the whole group.
 * - `rowCount` counts its matching records.
 * - `childCount` counts its children: groups of the next level, or records at the deepest.
 * - `children` holds one page of them when it is open, and is `null` when it is closed.
 */
export interface GridAnalyticsGroupRow<TRow> {
  readonly key: GridGroupKey;
  readonly path: readonly GridGroupKey[];
  readonly conditions: readonly GridFilterCondition[];
  readonly rowCount: number;
  readonly childCount: number;
  readonly aggregates: readonly AggregateEntryWire[];
  readonly children: GridAnalyticsChildren<TRow> | null;
}

/** The groups a grouped view's group filters left out, and the records in them. */
export interface GridHiddenGroups {
  readonly groups: number;
  readonly rows: number;
}

/**
 * A grouped view's answer.
 *
 * - `rowCount` counts every matching record.
 * - `childCount` counts the top level's children.
 * - `children` holds their first page.
 * - `total` holds the grand total's aggregates, or `null` when it was not asked for.
 * - `hidden` counts the groups the request's group filters left out, over the whole tree, open or not, and their
 *   records; it is left out when the request has no group filters.
 * - `idField` is the field that names a record: a grid that acts on picked records and whole groups together names
 *   the records by it.
 */
export interface GridAnalyticsGroupsResult<TRow> {
  readonly kind: "groups";
  readonly rowCount: number;
  readonly childCount: number;
  readonly total: { readonly aggregates: readonly AggregateEntryWire[] } | null;
  readonly idField: string;
  readonly hidden?: GridHiddenGroups;
  readonly children: GridAnalyticsChildren<TRow>;
}

/** One pivot group: its row path by its column path, its record count and aggregates. */
export const GridPivotGroupSchema = z.strictObject({
  path: z.array(GroupKeySchema).max(GRID_MAX_ANALYTICS_LEVELS),
  columnPath: z.array(GroupKeySchema).max(GRID_MAX_ANALYTICS_LEVELS),
  rowCount: CountSchema,
  aggregates: AggregatesSchema,
});
export type GridPivotGroup = z.infer<typeof GridPivotGroupSchema>;

/**
 * A pivot's answer, in the `GridAggregateResponse` shape a grid's pivot reads. `truncated` counts the groups, and their
 * rows, left out past `maxGroups` or past `GRID_MAX_PIVOT_COLUMNS` column paths; `hidden`, of a request with value
 * filters, the rows they left out.
 */
export const GridAnalyticsPivotResultSchema = z.strictObject({
  kind: z.literal("pivot"),
  groups: z.array(GridPivotGroupSchema).max(GRID_MAX_PIVOT_GROUPS),
  total: z.strictObject({ rowCount: CountSchema, aggregates: AggregatesSchema }).nullable(),
  truncated: z.strictObject({ hiddenGroups: CountSchema, hiddenRows: CountSchema }).nullable(),
  hidden: z.strictObject({ rowCount: CountSchema }).optional(),
});
export type GridAnalyticsPivotResult = z.infer<typeof GridAnalyticsPivotResultSchema>;

/** A server's analytics answer. */
export type GridAnalyticsResult<TRow> = GridAnalyticsGroupsResult<TRow> | GridAnalyticsPivotResult;

/** How many group rows and records a page of children holds, at every depth below it. */
export function countGridAnalyticsNodes<TRow>(children: GridAnalyticsChildren<TRow> | null): number {
  if (children === null) return 0;
  if (children.kind === "rows") return children.rows.length;
  return children.groups.reduce(
    (total: number, group: GridAnalyticsGroupRow<TRow>): number => total + 1 + countGridAnalyticsNodes(group.children),
    0,
  );
}

const PageCursorSchema = CursorSchema.nullable();

/**
 * The schema of a page of children at `depth` (0 for the top level's). The deepest depth allows records only, so the
 * schema is a fixed chain of `GRID_MAX_ANALYTICS_LEVELS` objects, not a recursive one: input nested deeper fails at
 * that depth without recursing.
 */
function childrenAt<TRow, TWire>(
  row: z.ZodType<TRow, TWire>,
  depth: number,
): z.ZodType<GridAnalyticsChildren<TRow>, GridAnalyticsChildren<TWire>> {
  const rows = z.strictObject({
    kind: z.literal("rows"),
    rows: z.array(row).max(GRID_MAX_GROUP_PAGE_SIZE),
    nextCursor: PageCursorSchema,
  });
  if (depth >= GRID_MAX_ANALYTICS_LEVELS) return rows;
  const group: z.ZodType<GridAnalyticsGroupRow<TRow>, GridAnalyticsGroupRow<TWire>> = z.strictObject({
    key: GroupKeySchema,
    path: z
      .array(GroupKeySchema)
      .min(depth + 1)
      .max(depth + 1),
    conditions: z.array(GridFilterConditionSchema).max(GRID_MAX_ANALYTICS_LEVELS),
    rowCount: CountSchema,
    childCount: CountSchema,
    aggregates: AggregatesSchema,
    children: childrenAt(row, depth + 1).nullable(),
  });
  const groups = z.strictObject({
    kind: z.literal("groups"),
    groups: z.array(group).max(GRID_MAX_GROUP_PAGE_SIZE),
    nextCursor: PageCursorSchema,
  });
  return z.union([rows, groups]);
}

/**
 * The schema of a grouped view's answer whose records have the endpoint's own `row` schema. Give a row schema whose
 * input is its output, and the answer can be an endpoint's `item(…)` output, as `GridPageSchema` can.
 */
export function GridAnalyticsGroupsResultSchema<TRow, TWire = TRow>(
  row: z.ZodType<TRow, TWire>,
): z.ZodType<GridAnalyticsGroupsResult<TRow>, GridAnalyticsGroupsResult<TWire>> {
  return z
    .strictObject({
      kind: z.literal("groups"),
      rowCount: CountSchema,
      childCount: CountSchema,
      total: z.strictObject({ aggregates: AggregatesSchema }).nullable(),
      idField: GridFieldSchema,
      hidden: z.strictObject({ groups: CountSchema, rows: CountSchema }).optional(),
      children: childrenAt(row, 0),
    })
    .refine(({ children }): boolean => countGridAnalyticsNodes(children) <= GRID_MAX_ANALYTICS_NODES, {
      error: `An answer holds at most ${GRID_MAX_ANALYTICS_NODES} group rows and records`,
    });
}

/** The schema of a server's analytics answer, a grouped view's or a pivot's. */
export function GridAnalyticsResultSchema<TRow, TWire = TRow>(
  row: z.ZodType<TRow, TWire>,
): z.ZodType<GridAnalyticsResult<TRow>, GridAnalyticsResult<TWire>> {
  return z.union([GridAnalyticsGroupsResultSchema(row), GridAnalyticsPivotResultSchema]);
}
