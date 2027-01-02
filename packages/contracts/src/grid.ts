// The wire contract of a data grid (#51, ADR-0034): the query a grid sends and the page it gets back. The API
// validates the query with these schemas and translates it in its own query code; it never turns a filter into SQL
// text. Every list and every nesting level has a bound, so a hostile query is refused before it costs anything.
//
// Instants are epoch milliseconds. A date-only value is `YYYY-MM-DD` text and never shifts. A calendar day of an
// instant column is sent as `gte` its start and `lt` the next day's start, both computed in the viewer's time zone
// (ADR-0038), so the server never guesses a zone.

import { z } from "zod";

import { CursorSchema } from "./pagination.js";

/** How deep filter groups may nest; the root group is level 1. */
export const GRID_FILTER_MAX_DEPTH = 4;
/** How many conditions and groups one group may hold. */
export const GRID_FILTER_MAX_CHILDREN = 20;
/** How many conditions a whole filter may hold. */
export const GRID_FILTER_MAX_CONDITIONS = 100;
/** How many values an `in` or `notIn` condition may list. */
export const GRID_MAX_SET_VALUES = 1000;
/** How many columns a query may sort by. */
export const GRID_MAX_SORTS = 16;
/** How many columns a query may group by. */
export const GRID_MAX_GROUPING = 8;
/** The longest global search. */
export const GRID_MAX_SEARCH_LENGTH = 500;
/** The most rows one page may hold. */
export const GRID_MAX_PAGE_SIZE = 1000;

const MAX_FIELD_LENGTH = 128;
const MAX_TEXT_LENGTH = 1000;
/** Names that would reach an object's prototype if a server used a field as a key. */
const RESERVED_FIELDS: ReadonlySet<string> = new Set(["__proto__", "constructor", "prototype"]);

/** A column's id as the wire carries it: a letter or underscore first, then letters, digits, `_`, `.` and `-`. */
export const GridFieldSchema = z
  .string()
  .min(1)
  .max(MAX_FIELD_LENGTH)
  .regex(/^[A-Za-z_][A-Za-z0-9_.-]*$/u, { error: "A field starts with a letter and has only letters, digits, _ . and -" })
  .refine((field: string): boolean => !RESERVED_FIELDS.has(field), { error: "This field name is reserved" });

export const GridSortDirectionSchema = z.enum(["asc", "desc"]);
export type GridSortDirection = z.infer<typeof GridSortDirectionSchema>;

/** Where empty values go. Always stated, so a server and a client cannot disagree. */
export const GridNullOrderSchema = z.enum(["first", "last"]);
export type GridNullOrder = z.infer<typeof GridNullOrderSchema>;

/** One column of the sort order. */
export const GridSortSchema = z.strictObject({
  field: GridFieldSchema,
  direction: GridSortDirectionSchema,
  nulls: GridNullOrderSchema,
});
export type GridSort = z.infer<typeof GridSortSchema>;

const TextSchema = z.string().max(MAX_TEXT_LENGTH);
/** A number a filter compares with: finite, so `NaN` and infinities never reach a server. */
const FiniteSchema = z.number().finite();
/** A value an ordering compares: a number (epoch ms for an instant) or text (a `YYYY-MM-DD` date). */
const OrderedSchema = z.union([FiniteSchema, TextSchema]);

/** Whether `from` and `to` are both numbers or both text, and `from` is not after `to`. */
function isOrderedRange(from: number | string, to: number | string): boolean {
  const numbers = z.tuple([FiniteSchema, FiniteSchema]).safeParse([from, to]);
  if (numbers.success) {
    const [low, high] = numbers.data;
    return low <= high;
  }
  const texts = z.tuple([TextSchema, TextSchema]).safeParse([from, to]);
  if (!texts.success) return false;
  const [first, last] = texts.data;
  return first <= last;
}

const ConditionBase = { kind: z.literal("condition"), field: GridFieldSchema };

const EqualityConditionSchema = z.strictObject({
  ...ConditionBase,
  operator: z.enum(["eq", "neq"]),
  value: z.union([TextSchema, FiniteSchema, z.boolean()]),
});
const OrderConditionSchema = z.strictObject({
  ...ConditionBase,
  operator: z.enum(["lt", "lte", "gt", "gte"]),
  value: OrderedSchema,
});
const TextConditionSchema = z.strictObject({
  ...ConditionBase,
  operator: z.enum(["contains", "notContains", "startsWith", "endsWith"]),
  value: TextSchema.min(1),
});
const SetConditionSchema = z.strictObject({
  ...ConditionBase,
  operator: z.enum(["in", "notIn"]),
  values: z
    .array(z.union([TextSchema, FiniteSchema]))
    .min(1)
    .max(GRID_MAX_SET_VALUES),
});
const RangeConditionSchema = z
  .strictObject({ ...ConditionBase, operator: z.literal("between"), from: OrderedSchema, to: OrderedSchema })
  .refine(({ from, to }): boolean => isOrderedRange(from, to), {
    error: "A range runs from a value to a larger one of the same kind",
  });
const EmptinessConditionSchema = z.strictObject({ ...ConditionBase, operator: z.enum(["isEmpty", "isNotEmpty"]) });

/**
 * One test on one column. Each operator family carries the operands it needs, and nothing else: `between` is
 * inclusive at both ends, and `isEmpty` matches `null`, a missing value and empty text.
 */
export const GridFilterConditionSchema = z.union([
  EqualityConditionSchema,
  OrderConditionSchema,
  TextConditionSchema,
  SetConditionSchema,
  RangeConditionSchema,
  EmptinessConditionSchema,
]);
export type GridFilterCondition = z.infer<typeof GridFilterConditionSchema>;
export type GridFilterOperator = GridFilterCondition["operator"];

export const GridFilterCombinatorSchema = z.enum(["and", "or"]);
export type GridFilterCombinator = z.infer<typeof GridFilterCombinatorSchema>;

/** A filter group: its children joined by `and` or `or`. A child is a condition or a nested group. */
export interface GridFilterGroup {
  readonly kind: "group";
  readonly combinator: GridFilterCombinator;
  readonly children: readonly GridFilterNode[];
}
export type GridFilterNode = GridFilterCondition | GridFilterGroup;

/**
 * The schema of a group at `level`. The deepest level allows conditions only, so the schema is a fixed chain of
 * `GRID_FILTER_MAX_DEPTH` objects, not a recursive one: input nested deeper fails at that level without recursing.
 */
function filterGroupAt(level: number): z.ZodType<GridFilterGroup> {
  const child =
    level >= GRID_FILTER_MAX_DEPTH ? GridFilterConditionSchema : z.union([GridFilterConditionSchema, filterGroupAt(level + 1)]);
  return z.strictObject({
    kind: z.literal("group"),
    combinator: GridFilterCombinatorSchema,
    children: z.array(child).min(1).max(GRID_FILTER_MAX_CHILDREN),
  });
}

/** How many conditions a filter tree holds. */
export function countGridFilterConditions(node: GridFilterNode): number {
  return node.kind === "condition"
    ? 1
    : node.children.reduce((total: number, child: GridFilterNode): number => total + countGridFilterConditions(child), 0);
}

/** A whole filter: a root group, nested at most `GRID_FILTER_MAX_DEPTH` deep, with at most `GRID_FILTER_MAX_CONDITIONS`. */
export const GridFilterGroupSchema: z.ZodType<GridFilterGroup> = filterGroupAt(1).refine(
  (group: GridFilterGroup): boolean => countGridFilterConditions(group) <= GRID_FILTER_MAX_CONDITIONS,
  { error: `A filter has at most ${GRID_FILTER_MAX_CONDITIONS} conditions` },
);

const PageSizeSchema = z.number().int().min(1).max(GRID_MAX_PAGE_SIZE);

/** Numbered pages: any page can be opened. */
export const GridOffsetPaginationSchema = z.strictObject({
  kind: z.literal("offset"),
  pageIndex: z.number().int().nonnegative(),
  pageSize: PageSizeSchema,
});
/** Pages read from cursor to cursor; `null` asks for the first page. */
export const GridCursorPaginationSchema = z.strictObject({
  kind: z.literal("cursor"),
  cursor: CursorSchema.nullable(),
  pageSize: PageSizeSchema,
});
export const GridPaginationSchema = z.discriminatedUnion("kind", [GridOffsetPaginationSchema, GridCursorPaginationSchema]);
export type GridPagination = z.infer<typeof GridPaginationSchema>;

/** Whether no string occurs twice. */
function isDistinct(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

/**
 * Everything a grid asks of a server: the sort order, the filter, the global search, the page and the grouping.
 * Every part is present, so a query means the same thing to every reader.
 */
export const GridQuerySchema = z.strictObject({
  sorting: z
    .array(GridSortSchema)
    .max(GRID_MAX_SORTS)
    .refine((sorting: readonly GridSort[]): boolean => isDistinct(sorting.map((sort: GridSort): string => sort.field)), {
      error: "Sort each column once",
    }),
  filter: GridFilterGroupSchema.nullable(),
  search: z.string().max(GRID_MAX_SEARCH_LENGTH),
  pagination: GridPaginationSchema,
  grouping: z.array(GridFieldSchema).max(GRID_MAX_GROUPING).refine(isDistinct, { error: "Group by each column once" }),
});
export type GridQuery = z.infer<typeof GridQuerySchema>;

// ─── Tree rows (#51, decision D3: a tree runs on the server too) ─────────────────────────────────────────────────────
// A grid over rows that hold rows asks for one level at a time: the top level, or the children of one parent. The
// server filters, searches, sorts and pages each level; a row stays when it or any row under it matches, so a match
// keeps the rows above it, and the page says which rows matched themselves and how many children each one has.

/** The longest id of a parent row. */
export const GRID_MAX_PARENT_ID_LENGTH = 128;

/**
 * Which rows of a tree a filter or search keeps (#51). `path`, the default: a row that matches, and the rows above it
 * for context. `subtree`: besides, every row under a row that matches, so a matching parent shows all of its children.
 * Over rows that form no tree, a row matches or not, whichever is asked.
 */
export const GridTreeMatchSchema = z.enum(["path", "subtree"]);
export type GridTreeMatch = z.infer<typeof GridTreeMatchSchema>;

/**
 * A grid query over tree rows: the rows under `parentId`, or the top level when it is left out or `null`, kept as
 * `treeMatch` says. Every other part is the grid query's, and applies to each level alike.
 */
export const GridTreeQuerySchema = GridQuerySchema.extend({
  parentId: z.string().min(1).max(GRID_MAX_PARENT_ID_LENGTH).nullable().optional(),
  treeMatch: GridTreeMatchSchema.optional(),
});
export type GridTreeQuery = z.infer<typeof GridTreeQuerySchema>;

/**
 * A tree row's place in a page: how many children it has under the same filter and search (what the level under it
 * holds), and whether it matched them; `false` says it is kept only because a row under it matched. Under
 * `treeMatch: "subtree"` a row under a row that matched matched too.
 */
export const GridTreeNodeSchema = z.strictObject({
  childCount: z.int().min(0),
  matched: z.boolean(),
});
export type GridTreeNode = z.infer<typeof GridTreeNodeSchema>;

/**
 * One page of a grid's rows. `total` is `null` when the server does not count; `nextCursor` is `null` on the last page.
 * A page of tree rows has `tree`: each row's node, in the rows' order.
 */
export interface GridPage<TRow> {
  readonly rows: readonly TRow[];
  readonly total: number | null;
  readonly nextCursor: string | null;
  readonly tree?: readonly GridTreeNode[] | undefined;
}

/**
 * The schema of a page whose rows have the endpoint's own `row` schema. `TWire` is a row as JSON carries it: give a
 * row schema whose input is its output, and the page can be an endpoint's `item(…)` output, which encodes both ways.
 */
export function GridPageSchema<TRow, TWire = TRow>(row: z.ZodType<TRow, TWire>): z.ZodType<GridPage<TRow>, GridPage<TWire>> {
  return z
    .strictObject({
      rows: z.array(row).max(GRID_MAX_PAGE_SIZE),
      total: z.number().int().nonnegative().nullable(),
      nextCursor: CursorSchema.nullable(),
      tree: z.array(GridTreeNodeSchema).max(GRID_MAX_PAGE_SIZE).optional(),
    })
    .refine(({ rows, total }): boolean => total === null || total >= rows.length, {
      error: "A page cannot hold more rows than the total",
    })
    .refine(({ rows, tree }): boolean => tree === undefined || tree.length === rows.length, {
      error: "A tree page has one node per row",
    });
}

// ─── What a server does beside reading pages (#51, the API track) ────────────────────────────────────────────────────
// A bulk command names its rows with a selection scope, a server export streams every matching row, and a facet
// request counts the values of a few columns. Each re-runs the query on the server, so a client never sends rows it
// cannot see, and a selection of "everything matching" is never a list the browser had to load.

/** How many ids one selection may list: picked one by one, or left out of "everything matching". */
export const GRID_MAX_SELECTION_IDS = 1000;
/** How many rows or cells one command outcome names. The reason says how many there were in all. */
export const GRID_MAX_OUTCOME_ISSUES = 100;
/** How many columns one export may write. */
export const GRID_MAX_EXPORT_COLUMNS = 100;

const MAX_HEADER_LENGTH = 200;
const MAX_REASON_LENGTH = 1000;
const MAX_TIME_ZONE_LENGTH = 64;

const CountSchema = z.number().int().nonnegative();

/** Which rows a query matches: its filter and its search, without an order or a page. */
/** The rows a grid's filter and search keep; over tree rows, `treeMatch` says which (the rows that match by default). */
export const GridMatchSchema = GridQuerySchema.pick({ filter: true, search: true }).extend({
  treeMatch: GridTreeMatchSchema.optional(),
});
export type GridMatch = z.infer<typeof GridMatchSchema>;

/** Rows picked one by one. */
export interface GridExplicitSelectionScope {
  readonly kind: "explicit";
  readonly ids: readonly string[];
}

/**
 * Every row that `match` matches, except `excluded`. `expectedCount` is how many rows the person confirmed: a server
 * that finds another number refuses the command as a conflict and changes nothing (answer 56).
 */
export interface GridAllMatchingSelectionScope {
  readonly kind: "all-matching";
  readonly match: GridMatch;
  readonly excluded: readonly string[];
  readonly expectedCount: number;
}

/** The rows a bulk command acts on. Picked rows and "everything matching" are never the same boolean (spec §5.8). */
export type GridSelectionScope = GridExplicitSelectionScope | GridAllMatchingSelectionScope;

/** The schema of a selection scope whose ids have the endpoint's own `id` schema. Each id is listed once. */
export function GridSelectionScopeSchema(id: z.ZodType<string, string>): z.ZodType<GridSelectionScope> {
  const ids = z
    .array(id)
    .max(GRID_MAX_SELECTION_IDS)
    .refine((values: readonly string[]): boolean => isDistinct(values), { error: "List each id once" });

  return z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("explicit"), ids: ids.min(1) }),
    z.strictObject({ kind: z.literal("all-matching"), match: GridMatchSchema, excluded: ids, expectedCount: CountSchema }),
  ]);
}

/** One problem with one row, or with one cell when `columnId` is set. */
export const GridOutcomeIssueSchema = z.strictObject({
  rowId: z.string().min(1).max(MAX_FIELD_LENGTH),
  columnId: GridFieldSchema.nullable(),
  message: z.string().min(1).max(MAX_REASON_LENGTH),
});
export type GridOutcomeIssue = z.infer<typeof GridOutcomeIssueSchema>;

const IssuesSchema = z.array(GridOutcomeIssueSchema).max(GRID_MAX_OUTCOME_ISSUES);

/**
 * How a bulk command ended. It never carries rows: the grid reads them again. `applied` changed `affected` rows;
 * `rejected` changed nothing, because of the rows in `issues`; `conflict` changed nothing, because the rows are not the
 * ones the person confirmed: `expectedCount` were, `actualCount` are now, and `issues` names the picked rows that are
 * gone.
 */
export const GridBulkOutcomeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("applied"), affected: CountSchema }),
  z.strictObject({ kind: z.literal("rejected"), reason: z.string().min(1).max(MAX_REASON_LENGTH), issues: IssuesSchema }),
  z.strictObject({ kind: z.literal("conflict"), expectedCount: CountSchema, actualCount: CountSchema, issues: IssuesSchema }),
]);
export type GridBulkOutcome = z.infer<typeof GridBulkOutcomeSchema>;

/** Whether the runtime knows this IANA time zone. */
function isKnownTimeZone(timeZone: string): boolean {
  try {
    return new Intl.DateTimeFormat("en", { timeZone }).resolvedOptions().timeZone.length > 0;
  } catch {
    return false;
  }
}

/** An IANA time zone, such as `Asia/Kuala_Lumpur` or `UTC`. */
export const GridTimeZoneSchema = z
  .string()
  .min(1)
  .max(MAX_TIME_ZONE_LENGTH)
  .refine(isKnownTimeZone, { error: "Name a time zone such as Asia/Kuala_Lumpur or UTC" });

/** The files an export may be written as: CSV, an Excel workbook, or a PDF of pages. */
export const GridExportFormatSchema = z.enum(["csv", "xlsx", "pdf"]);
export type GridExportFormat = z.infer<typeof GridExportFormatSchema>;

/** The media type of each file an export may be written as. */
export const GRID_EXPORT_MEDIA_TYPES = {
  csv: "text/csv",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
} satisfies Readonly<Record<GridExportFormat, string>>;

/** The longest title of an exported file: the sheet of a workbook, the heading of a PDF. */
export const GRID_MAX_EXPORT_TITLE_LENGTH = 120;

/** One column of an export: the field it reads and the heading it gets. */
export const GridExportColumnSchema = z.strictObject({
  field: GridFieldSchema,
  header: z.string().min(1).max(MAX_HEADER_LENGTH),
});
export type GridExportColumn = z.infer<typeof GridExportColumnSchema>;

/**
 * Every row a query matches, in its order, as a file (answer 38). `columns` are written in their order; an instant is
 * written in `timeZone`, the viewer's own (ADR-0038).
 */
export const GridExportRequestSchema = GridQuerySchema.pick({ sorting: true, filter: true, search: true }).extend({
  columns: z
    .array(GridExportColumnSchema)
    .min(1)
    .max(GRID_MAX_EXPORT_COLUMNS)
    .refine(
      (columns: readonly GridExportColumn[]): boolean =>
        isDistinct(columns.map((column: GridExportColumn): string => column.field)),
      { error: "Export each column once" },
    ),
  timeZone: GridTimeZoneSchema,
});
export type GridExportRequest = z.infer<typeof GridExportRequestSchema>;

/**
 * An export that may be written as any of the formats (#51): CSV unless `format` says otherwise. `title` names the
 * workbook's sheet and heads the PDF's first page.
 */
export const GridFileExportRequestSchema = GridExportRequestSchema.extend({
  format: GridExportFormatSchema.default("csv"),
  title: z.string().trim().min(1).max(GRID_MAX_EXPORT_TITLE_LENGTH).default("Export"),
});
export type GridFileExportRequest = z.infer<typeof GridFileExportRequestSchema>;

/** How many columns one facet request may count. */
export const GRID_MAX_FACET_FIELDS = 8;
/** How many values one facet lists, the most frequent first. */
export const GRID_MAX_FACET_VALUES = 100;

/** The columns whose values to count, among the rows `match` matches. */
export const GridFacetRequestSchema = z.strictObject({
  match: GridMatchSchema,
  fields: z.array(GridFieldSchema).min(1).max(GRID_MAX_FACET_FIELDS).refine(isDistinct, { error: "Count each column once" }),
});
export type GridFacetRequest = z.infer<typeof GridFacetRequestSchema>;

/** One value of a column and how many matching rows have it. `null` stands for an empty value. */
export const GridFacetValueSchema = z.strictObject({
  value: z.union([TextSchema, FiniteSchema, z.boolean(), z.null()]),
  count: z.number().int().positive(),
});
export type GridFacetValue = z.infer<typeof GridFacetValueSchema>;

/** The values of one column, the most frequent first. `otherCount` counts the rows whose values did not fit the list. */
export const GridFacetSchema = z.strictObject({
  field: GridFieldSchema,
  values: z.array(GridFacetValueSchema).max(GRID_MAX_FACET_VALUES),
  otherCount: CountSchema,
});
export type GridFacet = z.infer<typeof GridFacetSchema>;

/** The facets a request asked for, in its order. */
export const GridFacetsSchema = z.strictObject({ facets: z.array(GridFacetSchema).max(GRID_MAX_FACET_FIELDS) });
export type GridFacets = z.infer<typeof GridFacetsSchema>;

// ─── Aggregating on the server (#51, owner answer 3) ─────────────────────────────────────────────────────────────────
// A grid sends a GridAggregateRequest beside its query: grouping levels, optional pivot columns, measures with their
// aggregations, and which totals. The server answers with a GridAggregateResponse. The wire carries no floats:
// decimals and minor units travel as exact text, and every list is bounded. `@repo/ui-kit-logic` reads a response
// into the grid's own values (`readGridAggregateResponse`, its anti-corruption layer).

/** The bounds on server aggregation. */
export interface GridAggregateLimits {
  readonly maxLevels: number;
  readonly maxMeasures: number;
  readonly maxAggregationsPerMeasure: number;
  readonly maxGroups: number;
  readonly maxTextLength: number;
}

/** The grid's server-aggregation bounds. */
export const GRID_AGGREGATE_LIMITS: GridAggregateLimits = {
  maxLevels: 8,
  maxMeasures: 32,
  maxAggregationsPerMeasure: 16,
  maxGroups: 100_000,
  maxTextLength: 400,
};

/** The longest text of one group key. */
export const GRID_GROUP_KEY_MAX_LENGTH = 1000;
/** The most decimal places an aggregation may round to. */
export const GRID_DECIMAL_MAX_SCALE = 100;

const WireFieldSchema = z.string().min(1).max(200);

/** Three upper-case Latin letters: the shape of an ISO 4217 alphabetic code. */
export const CurrencyCodeSchema = z.string().regex(/^[A-Z]{3}$/u, "An ISO 4217 code is three upper-case letters");

/**
 * The rounding modes, by what they do to a value that lies between two results:
 * - `half-even`: to the nearer; a tie goes to the even neighbour (2.5 → 2, 3.5 → 4, -2.5 → -2).
 * - `half-up`: to the nearer; a tie goes away from zero (2.5 → 3, -2.5 → -3).
 * - `toward-zero`: always towards zero, truncating (2.9 → 2, -2.9 → -2).
 * - `away-from-zero`: always away from zero (2.1 → 3, -2.1 → -3).
 */
export const GRID_ROUNDING_MODES: readonly ["half-even", "half-up", "toward-zero", "away-from-zero"] = [
  "half-even",
  "half-up",
  "toward-zero",
  "away-from-zero",
];

/** One rounding mode, as the wire and a saved configuration carry it. */
export const GridRoundingModeSchema = z.enum(GRID_ROUNDING_MODES);

/** A stable group key: the `null` bucket (no value), the `empty` bucket (blank text), or a value's text. */
export const GroupKeySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("null") }).readonly(),
  z.object({ kind: z.literal("empty") }).readonly(),
  z.object({ kind: z.literal("value"), value: z.string().min(1).max(GRID_GROUP_KEY_MAX_LENGTH) }).readonly(),
]);

/** An aggregator's id: a letter, then letters, digits, `_` or `-`. */
export const AggregatorIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z][\w-]*$/);

/** Which aggregation to run, as a saved configuration holds it. Defaults: scale 10, half-even, of the grand total. */
export const AggregationRequestSchema = z
  .object({
    aggregator: AggregatorIdSchema,
    scale: z.number().int().min(0).max(GRID_DECIMAL_MAX_SCALE).optional(),
    rounding: GridRoundingModeSchema.optional(),
    percentOf: z.enum(["grand", "parent"]).optional(),
  })
  .readonly();

/** A decimal on the wire: canonical text, no exponent, no trailing zeros, no negative zero (`"-12.5"`, `"0"`). */
export const DecimalWireSchema = z
  .string()
  .max(GRID_AGGREGATE_LIMITS.maxTextLength)
  .regex(/^(?:0|-?(?:[1-9]\d*(?:\.\d*[1-9])?|0\.\d*[1-9]))$/);

/** A whole number on the wire, as text so it can pass Number.MAX_SAFE_INTEGER. */
export const IntegerWireSchema = z
  .string()
  .max(GRID_AGGREGATE_LIMITS.maxTextLength)
  .regex(/^(?:0|-?[1-9]\d*)$/);

/** How the server orders one level's groups. */
export const GridAggregateSortSchema = z.discriminatedUnion("by", [
  z.object({
    by: z.literal("key"),
    direction: z.enum(["asc", "desc"]).default("asc"),
    nulls: z.enum(["first", "last"]).default("last"),
  }),
  z.object({
    by: z.literal("aggregate"),
    measure: WireFieldSchema,
    aggregator: WireFieldSchema,
    direction: z.enum(["asc", "desc"]).default("asc"),
  }),
]);

/** What to aggregate on the server, beside the grid's query. */
export const GridAggregateRequestSchema = z
  .object({
    groupBy: z
      .array(
        z.object({
          field: WireFieldSchema,
          sort: GridAggregateSortSchema.default({ by: "key", direction: "asc", nulls: "last" }),
        }),
      )
      .max(GRID_AGGREGATE_LIMITS.maxLevels)
      .default([]),
    /** Column dimensions, for a pivot computed on the server: each group is then a row path by a column path. */
    pivotBy: z
      .array(z.object({ field: WireFieldSchema }))
      .max(GRID_AGGREGATE_LIMITS.maxLevels)
      .default([]),
    measures: z
      .array(
        z.object({
          id: WireFieldSchema,
          field: WireFieldSchema,
          aggregations: z.array(AggregationRequestSchema).min(1).max(GRID_AGGREGATE_LIMITS.maxAggregationsPerMeasure),
        }),
      )
      .min(1)
      .max(GRID_AGGREGATE_LIMITS.maxMeasures),
    /** `subtotals`: a group for every level, not only the deepest; `grand`: the total over every record. */
    totals: z
      .object({ subtotals: z.boolean().default(true), grand: z.boolean().default(true) })
      .default({ subtotals: true, grand: true }),
    maxGroups: z.number().int().min(1).max(GRID_AGGREGATE_LIMITS.maxGroups).default(10_000),
  })
  .refine((request) => new Set(request.measures.map((measure) => measure.id)).size === request.measures.length, {
    message: "Two measures share an id.",
    path: ["measures"],
  });

/** A server aggregation request as written. */
export type GridAggregateRequestInput = z.input<typeof GridAggregateRequestSchema>;

/** A server aggregation request with its defaults. */
export type GridAggregateRequest = z.output<typeof GridAggregateRequestSchema>;

/** One aggregate on the wire: exact text for decimals and minor units, never a float. */
export const AggregateValueWireSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("decimal"), value: DecimalWireSchema }),
  z.object({ kind: z.literal("money"), currency: CurrencyCodeSchema, minor: IntegerWireSchema }),
  z.object({ kind: z.literal("count"), value: z.number().int().min(0) }),
  z.object({ kind: z.literal("empty") }),
  z.object({ kind: z.literal("division-by-zero") }),
  z.object({
    kind: z.literal("error"),
    code: z.enum(["unknown-aggregator", "unsupported-measure", "aggregator-failed", "invalid-response"]),
    message: z.string().max(GRID_AGGREGATE_LIMITS.maxTextLength),
  }),
]);

/** One aggregate on the wire. */
export type AggregateValueWire = z.output<typeof AggregateValueWireSchema>;

/** One aggregate of one measure on the wire. */
export const AggregateEntryWireSchema = z.object({
  measure: WireFieldSchema,
  aggregator: WireFieldSchema,
  value: AggregateValueWireSchema,
});

/** One aggregate entry on the wire. */
export type AggregateEntryWire = z.output<typeof AggregateEntryWireSchema>;

const AggregatesWireSchema = z
  .array(AggregateEntryWireSchema)
  .max(GRID_AGGREGATE_LIMITS.maxMeasures * GRID_AGGREGATE_LIMITS.maxAggregationsPerMeasure);

/** One group the server computed: its row path, its column path (for a pivot), its record count and aggregates. */
export const GridAggregateGroupSchema = z.object({
  path: z.array(GroupKeySchema).max(GRID_AGGREGATE_LIMITS.maxLevels),
  columnPath: z.array(GroupKeySchema).max(GRID_AGGREGATE_LIMITS.maxLevels).default([]),
  rowCount: z.number().int().min(0),
  aggregates: AggregatesWireSchema,
});

/** The server's answer. `truncated` says how many groups (and rows) it left out past `maxGroups`. */
export const GridAggregateResponseSchema = z.object({
  groups: z.array(GridAggregateGroupSchema).max(GRID_AGGREGATE_LIMITS.maxGroups),
  total: z.object({ rowCount: z.number().int().min(0), aggregates: AggregatesWireSchema }).nullable(),
  truncated: z
    .object({ hiddenGroups: z.number().int().min(0), hiddenRows: z.number().int().min(0) })
    .nullable()
    .default(null),
});

/** A server aggregation response as the wire carries it. */
export type GridAggregateResponse = z.input<typeof GridAggregateResponseSchema>;
