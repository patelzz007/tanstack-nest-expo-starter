// The pivot configuration: what goes down the side, across the top, into the cells, and how it is filtered, sorted,
// totalled, collapsed and limited. It is plain data, so it can be saved with a view, put in a URL or sent to a
// server, and it is versioned: `migratePivotConfig` reads any saved version and brings it to the current one.
// Every list and string is bounded, keys are checked, and parsing builds fresh objects, so a saved configuration
// cannot pollute a prototype or make the grid do unbounded work.

import { z } from "zod";

import type { DataValue } from "../../rich-text/data-value";
import { AggregatorIdSchema } from "../aggregation/aggregate";
import { DECIMAL_LIMITS, GridDecimal } from "../decimal/decimal";
import { GridRoundingModeSchema } from "../decimal/rounding";
import { GROUP_KEY_LIMITS, GROUPING_LIMITS, GroupKeySchema, groupKeyToken } from "../grouping/group-key";

/** How a value filter (a `having`) compares a group's aggregate with its value. */
export const GroupComparisonOperatorSchema = z.enum(["eq", "ne", "gt", "gte", "lt", "lte"]);

/** One of {@link GroupComparisonOperatorSchema}'s comparisons. */
export type GroupComparisonOperator = z.infer<typeof GroupComparisonOperatorSchema>;

/** The version this release writes. */
export const PIVOT_CONFIG_VERSION = 1;

/** The bounds on a pivot configuration. */
export interface PivotLimits {
  readonly maxDimensions: number;
  readonly maxValues: number;
  readonly maxAggregationsPerValue: number;
  readonly maxFilters: number;
  readonly maxFilterKeys: number;
  readonly maxCollapsed: number;
  readonly maxFieldIdLength: number;
  /** The largest column limit a configuration may set. */
  readonly maxColumnsCeiling: number;
  /** The column limit when a configuration sets none. */
  readonly defaultMaxColumns: number;
}

/** The grid's pivot bounds. */
export const PIVOT_LIMITS: PivotLimits = {
  maxDimensions: GROUPING_LIMITS.maxLevels,
  maxValues: 32,
  maxAggregationsPerValue: 16,
  maxFilters: 32,
  maxFilterKeys: 1000,
  maxCollapsed: 10_000,
  maxFieldIdLength: 200,
  maxColumnsCeiling: 10_000,
  defaultMaxColumns: 200,
};

/** A field or value id. */
const FieldIdSchema = z.string().min(1).max(PIVOT_LIMITS.maxFieldIdLength);

const DirectionSchema = z.enum(["asc", "desc"]);

/**
 * How a dimension orders its keys: by key, by one of a value's aggregates (row totals for a row dimension, column
 * totals for a column dimension), or in first-seen order.
 */
export const PivotDimensionSortSchema = z.discriminatedUnion("by", [
  z.object({ by: z.literal("key"), direction: DirectionSchema.default("asc"), nulls: z.enum(["first", "last"]).default("last") }),
  z.object({
    by: z.literal("value"),
    value: FieldIdSchema,
    aggregator: AggregatorIdSchema,
    direction: DirectionSchema.default("asc"),
  }),
  z.object({ by: z.literal("first-seen") }),
]);

/** A row or column dimension. `ensureKeys` are buckets shown even when no record falls into them. */
export const PivotDimensionSchema = z.object({
  field: FieldIdSchema,
  sort: PivotDimensionSortSchema.default({ by: "key", direction: "asc", nulls: "last" }),
  ensureKeys: z.array(z.string().min(1).max(GROUP_KEY_LIMITS.maxKeyLength)).max(PIVOT_LIMITS.maxFilterKeys).default([]),
});

/** A filter on the records: only the keys in `include` (when given), and none in `exclude`. */
export const PivotFilterSchema = z.object({
  field: FieldIdSchema,
  include: z.array(GroupKeySchema).max(PIVOT_LIMITS.maxFilterKeys).optional(),
  exclude: z.array(GroupKeySchema).max(PIVOT_LIMITS.maxFilterKeys).default([]),
});

/**
 * A value: a measure field and the aggregations every cell shows for it. A percentage of total divides by the
 * grand total, the cell's row total, or its column total.
 */
export const PivotValueSchema = z.object({
  id: FieldIdSchema,
  field: FieldIdSchema,
  aggregations: z.array(AggregatorIdSchema).min(1).max(PIVOT_LIMITS.maxAggregationsPerValue),
  scale: z.number().int().min(0).max(DECIMAL_LIMITS.maxScale).optional(),
  rounding: GridRoundingModeSchema.optional(),
  percentOf: z.enum(["grand", "row", "column"]).default("grand"),
  label: z.string().max(PIVOT_LIMITS.maxFieldIdLength).optional(),
  /** The field that weighs each row of a `weightedAverage`; a weighted average without one is an error value. */
  weightField: FieldIdSchema.optional(),
});

/** Exact decimal text, read into a decimal. */
const DecimalTextSchema = z
  .string()
  .max(DECIMAL_LIMITS.maxInputLength)
  .transform((text, context) => {
    const parsed = GridDecimal.parse(text);
    if (!parsed.ok) {
      context.addIssue({
        code: "custom",
        message: `"${parsed.error.preview}" is not a decimal number (${parsed.error.reason}).`,
      });
      return z.NEVER;
    }
    return parsed.value;
  });

/**
 * Hides the row groups of one level (`depth`, the deepest when omitted) whose aggregate fails the comparison, with
 * their records, from the whole pivot. It is evaluated on the records before any value filter hides some.
 */
export const PivotValueFilterSchema = z.object({
  value: FieldIdSchema,
  aggregator: AggregatorIdSchema,
  operator: GroupComparisonOperatorSchema,
  operand: DecimalTextSchema,
  depth: z
    .number()
    .int()
    .min(0)
    .max(PIVOT_LIMITS.maxDimensions - 1)
    .optional(),
});

/** The ids of collapsed row and column groups. */
const CollapsedSchema = z
  .array(z.string().max(PIVOT_LIMITS.maxFieldIdLength * PIVOT_LIMITS.maxDimensions))
  .max(PIVOT_LIMITS.maxCollapsed);

/** The ids that occur more than once in `ids`. */
function duplicatesOf(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) {
      duplicates.add(id);
    }
    seen.add(id);
  }
  return [...duplicates];
}

/** A pivot configuration, current version. */
export const PivotConfigSchema = z
  .object({
    version: z.literal(PIVOT_CONFIG_VERSION),
    rows: z.array(PivotDimensionSchema).max(PIVOT_LIMITS.maxDimensions).default([]),
    columns: z.array(PivotDimensionSchema).max(PIVOT_LIMITS.maxDimensions).default([]),
    values: z.array(PivotValueSchema).max(PIVOT_LIMITS.maxValues).default([]),
    filters: z.array(PivotFilterSchema).max(PIVOT_LIMITS.maxFilters).default([]),
    valueFilters: z.array(PivotValueFilterSchema).max(PIVOT_LIMITS.maxFilters).default([]),
    totals: z
      .object({ rows: z.boolean().default(true), columns: z.boolean().default(true), grand: z.boolean().default(true) })
      .default({ rows: true, columns: true, grand: true }),
    maxColumns: z.number().int().min(1).max(PIVOT_LIMITS.maxColumnsCeiling).default(PIVOT_LIMITS.defaultMaxColumns),
    collapsed: z
      .object({ rows: CollapsedSchema.default([]), columns: CollapsedSchema.default([]) })
      .default({ rows: [], columns: [] }),
  })
  .superRefine((config, context) => {
    const dimensionFields = [...config.rows, ...config.columns].map((dimension) => dimension.field);
    for (const field of duplicatesOf(dimensionFields)) {
      context.addIssue({ code: "custom", path: ["rows"], message: `The field "${field}" is used by more than one dimension.` });
    }
    for (const id of duplicatesOf(config.values.map((value) => value.id))) {
      context.addIssue({ code: "custom", path: ["values"], message: `Two values share the id "${id}".` });
    }
    for (const value of config.values) {
      for (const aggregator of duplicatesOf(value.aggregations)) {
        context.addIssue({ code: "custom", path: ["values"], message: `The value "${value.id}" lists "${aggregator}" twice.` });
      }
    }
    for (const filter of config.filters) {
      if (duplicatesOf([...(filter.include ?? []), ...filter.exclude].map(groupKeyToken)).length > 0) {
        context.addIssue({ code: "custom", path: ["filters"], message: `The filter on "${filter.field}" lists a key twice.` });
      }
    }
  });

/** A pivot configuration as written (defaults may be left out). */
export type PivotConfigInput = z.input<typeof PivotConfigSchema>;

/** A pivot configuration with every default filled in. */
export type PivotConfig = z.output<typeof PivotConfigSchema>;

/** One dimension of a configuration. */
export type PivotDimension = z.output<typeof PivotDimensionSchema>;

/** One value of a configuration. */
export type PivotValue = z.output<typeof PivotValueSchema>;

/** One value filter of a configuration. */
export type PivotValueFilter = z.output<typeof PivotValueFilterSchema>;

/** One record filter of a configuration. */
export type PivotFilter = z.output<typeof PivotFilterSchema>;

/**
 * Why a saved configuration could not be read:
 * - `invalid-json`: the text is not JSON.
 * - `unsupported-version`: it has no whole-number version, or one this release cannot read (newer, or below 1).
 * - `invalid`: it is the current version but breaks the schema; `issues` says where.
 */
export interface PivotConfigError {
  readonly reason: "invalid-json" | "unsupported-version" | "invalid";
  readonly issues: readonly string[];
}

/** The outcome of reading a saved configuration. */
export type PivotConfigParseResult =
  | { readonly ok: true; readonly config: PivotConfig }
  | { readonly ok: false; readonly error: PivotConfigError };

const VersionSchema = z.object({ version: z.number().int() });

/**
 * Reads a saved configuration of any version and returns it as the current version. Version 1 is the first, so
 * today it is checked and returned; a later version adds one step here for each version before it, so every saved
 * view keeps working. A configuration from a newer release is refused rather than misread.
 */
export function migratePivotConfig(saved: DataValue): PivotConfigParseResult {
  const envelope = VersionSchema.safeParse(saved);
  if (!envelope.success || envelope.data.version !== PIVOT_CONFIG_VERSION) {
    const found = envelope.success ? `version ${String(envelope.data.version)}` : "no version";
    return {
      ok: false,
      error: {
        reason: "unsupported-version",
        issues: [`Found ${found}; this release reads version ${String(PIVOT_CONFIG_VERSION)}.`],
      },
    };
  }
  const parsed = PivotConfigSchema.safeParse(saved);
  return parsed.success
    ? { ok: true, config: parsed.data }
    : {
        ok: false,
        error: { reason: "invalid", issues: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`) },
      };
}

/** Reads a configuration saved as JSON text (see {@link migratePivotConfig}). */
export function parsePivotConfigJson(text: string): PivotConfigParseResult {
  let saved: DataValue;
  try {
    saved = JSON.parse(text);
  } catch {
    return { ok: false, error: { reason: "invalid-json", issues: ["The saved pivot configuration is not JSON."] } };
  }
  return migratePivotConfig(saved);
}

/** The configuration as JSON text, to save. Decimals are written as exact text. */
export function serializePivotConfig(config: PivotConfig): string {
  return JSON.stringify(config);
}

/** A configuration with every default: no dimensions, no values. */
export function emptyPivotConfig(): PivotConfig {
  return PivotConfigSchema.parse({ version: PIVOT_CONFIG_VERSION });
}
