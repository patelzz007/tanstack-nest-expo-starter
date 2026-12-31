// Aggregating on the server: the read side of "group, measure and total these records where they live". A grid
// sends a GridAggregateRequest (grouping levels, optional pivot columns, measures with their aggregations, which
// totals) beside its query, through the GridAggregateSource port; the server answers with a GridAggregateResponse.
// The wire carries no floats: decimals and minor units travel as exact text, and every list is bounded.
// `readGridAggregateResponse` is the anti-corruption layer: it checks a response and turns it into the grid's own
// aggregate values. The in-memory adapter is
// `createLocalAggregateSource`, beside the grouping it runs on.
//
// The wire schemas use plain Zod and nothing else of this package, so they can move into @repo/contracts.

import { z } from "zod";

import type { DataValue } from "../../rich-text/data-value";
import { GridDecimal } from "../decimal/decimal";
import { CurrencyCodeSchema } from "../format/currency";
import { GroupKeySchema, groupPathId, type GroupKey } from "../grouping/group-key";
import { resolveCurrencyUnit, type CurrencyMinorUnitLookup } from "../money/currency";
import { Money } from "../money/money";
import { AggregationRequestSchema } from "./aggregate";
import type { AggregateEntry, AggregateValue } from "./aggregate-value";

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

const WireFieldSchema = z.string().min(1).max(200);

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

/**
 * The port through which the grid aggregates on the server. `TQuery` is the grid's query (filters, search): the
 * server aggregates exactly the records that query matches, and enforces who may see them. A source rejects with
 * the signal's reason when the signal aborts.
 */
export interface GridAggregateSource<TQuery> {
  readonly aggregate: (
    query: TQuery,
    request: GridAggregateRequest,
    options: { readonly signal: AbortSignal },
  ) => Promise<GridAggregateResponse>;
}

/** One aggregate as the grid reads it from a server: no sample stats, which only the server saw. */
export type ServerAggregateEntry = Omit<AggregateEntry, "stats">;

/** One group as the grid reads it. Its `id` is the group id of its row path followed by its column path. */
export interface ServerAggregateGroup {
  readonly id: string;
  readonly path: readonly GroupKey[];
  readonly columnPath: readonly GroupKey[];
  readonly rowCount: number;
  readonly aggregates: readonly ServerAggregateEntry[];
}

/** A server response as the grid's read model. */
export interface ServerAggregateResult {
  readonly groups: readonly ServerAggregateGroup[];
  readonly total: { readonly rowCount: number; readonly aggregates: readonly ServerAggregateEntry[] } | null;
  readonly truncated: { readonly hiddenGroups: number; readonly hiddenRows: number } | null;
}

/** The outcome of reading a server response: the read model, or the issues that made it unreadable. */
export type ServerAggregateReadResult =
  | { readonly ok: true; readonly value: ServerAggregateResult }
  | { readonly ok: false; readonly issues: readonly string[] };

/** An `invalid-response` error value. */
function invalidResponse(message: string): AggregateValue {
  return { kind: "error", code: "invalid-response", message };
}

/** A wire aggregate as the grid's value. Money needs its currency's exponent; an unknown currency is an error value. */
export function fromWireAggregateValue(wire: AggregateValueWire, lookup: CurrencyMinorUnitLookup): AggregateValue {
  switch (wire.kind) {
    case "decimal": {
      const parsed = GridDecimal.parse(wire.value);
      return parsed.ok
        ? { kind: "decimal", value: parsed.value }
        : invalidResponse(`"${parsed.error.preview}" is not a decimal.`);
    }
    case "money": {
      const unit = resolveCurrencyUnit(wire.currency, lookup);
      if (!unit.ok) {
        return invalidResponse(`The currency "${wire.currency}" is not known (${unit.error.kind}).`);
      }
      return IntegerWireSchema.safeParse(wire.minor).success
        ? { kind: "money", value: Money.ofMinor(BigInt(wire.minor), unit.value) }
        : invalidResponse(`"${wire.minor}" is not a whole number of minor units.`);
    }
    case "count":
    case "empty":
    case "division-by-zero":
    case "error":
      return wire;
  }
}

/** A grid aggregate as it travels on the wire. */
export function toWireAggregateValue(value: AggregateValue): AggregateValueWire {
  switch (value.kind) {
    case "decimal":
      return { kind: "decimal", value: value.value.toString() };
    case "money":
      return { kind: "money", currency: value.value.unit.code, minor: value.value.minor.toString() };
    case "count":
    case "empty":
    case "division-by-zero":
    case "error":
      return value;
  }
}

/** Checks a server response and turns it into the grid's read model. */
export function readGridAggregateResponse(input: DataValue, lookup: CurrencyMinorUnitLookup): ServerAggregateReadResult {
  const parsed = GridAggregateResponseSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, issues: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`) };
  }
  const entries = (aggregates: readonly AggregateEntryWire[]): ServerAggregateEntry[] =>
    aggregates.map((entry) => ({
      measure: entry.measure,
      aggregator: entry.aggregator,
      value: fromWireAggregateValue(entry.value, lookup),
    }));
  const { groups, total, truncated } = parsed.data;
  return {
    ok: true,
    value: {
      groups: groups.map((group) => ({
        id: groupPathId([...group.path, ...group.columnPath]),
        path: group.path,
        columnPath: group.columnPath,
        rowCount: group.rowCount,
        aggregates: entries(group.aggregates),
      })),
      total: total === null ? null : { rowCount: total.rowCount, aggregates: entries(total.aggregates) },
      truncated,
    },
  };
}
