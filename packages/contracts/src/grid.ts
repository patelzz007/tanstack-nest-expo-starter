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

/** One page of a grid's rows. `total` is `null` when the server does not count; `nextCursor` is `null` on the last page. */
export interface GridPage<TRow> {
  readonly rows: readonly TRow[];
  readonly total: number | null;
  readonly nextCursor: string | null;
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
    })
    .refine(({ rows, total }): boolean => total === null || total >= rows.length, {
      error: "A page cannot hold more rows than the total",
    });
}
