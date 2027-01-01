// What a showcase dataset's demo shows beside its rows (#51): its column hints (the renderer, format and aggregation
// each column wants) and its KPI tiles. The API stores them with the dataset and sends them as plain JSON in its
// description (`GET /showcase-datasets/:id`); an example reads them with these schemas. Nothing here renders.

import { ColumnFormatSchema, KpiValueSchema } from "@repo/ui-kit-logic";
import { z } from "zod";

/** The renderer keys of `@repo/ui`'s cell registry (`DATA_TABLE_CELL_RENDERER_KEYS`; a test keeps the two equal). */
export const ShowcaseRendererKeySchema = z.enum([
  "text",
  "number",
  "currency",
  "percentage",
  "progress",
  "sparkline",
  "bar",
  "heatmap",
  "trend",
  "status",
  "badge",
  "rating",
  "date",
  "avatar",
  "link",
  "action",
  "check",
  "rank",
  "chips",
  "strip",
]);

/** A renderer key. */
export type ShowcaseRendererKey = z.output<typeof ShowcaseRendererKeySchema>;

/** The variants each renderer has today, from its config type in `@repo/ui`. */
const RENDERER_VARIANTS: ReadonlyMap<ShowcaseRendererKey, readonly string[]> = new Map([
  ["sparkline", ["line", "area", "bars", "dots", "range-band", "dot-matrix"]],
  ["bar", ["value", "diverging", "bullet", "split", "stacked"]],
  ["progress", ["bar", "ring", "gauge"]],
  ["rating", ["stars", "numeric"]],
  ["strip", ["tiles", "images", "swarm", "span"]],
]);

/** The ids of the built-in aggregators of `@repo/ui-kit-logic` (`BUILT_IN_AGGREGATOR_IDS`; a test keeps them equal). */
export const ShowcaseAggregationSchema = z.enum([
  "sum",
  "average",
  "min",
  "max",
  "count",
  "distinctCount",
  "median",
  "percentOfTotal",
  "runningTotal",
  "weightedAverage",
]);

/** An aggregator id. */
export type ShowcaseAggregation = z.output<typeof ShowcaseAggregationSchema>;

/** One column as a scenario wants it. */
export const ShowcaseColumnHintSchema = z
  .object({
    /** The row's field. With `repeat`, the field is a map from each repeated column's key to its value. */
    id: z.string().regex(/^[a-z][A-Za-z0-9]*$/u),
    header: z.string().min(1),
    renderer: ShowcaseRendererKeySchema,
    variant: z.string().min(1).optional(),
    format: ColumnFormatSchema.optional(),
    aggregation: ShowcaseAggregationSchema.optional(),
    pin: z.enum(["left", "right"]).optional(),
    editable: z.boolean().default(false),
    /** One column per entry of this exported list (days, months, brands): the name of the export that lists them. */
    repeat: z.string().min(1).optional(),
    /**
     * The top of a bar's or heatmap's scale, when no column of the rows holds it: the busiest lane of a matrix, whose
     * lanes sit in one field the API cannot aggregate.
     */
    max: z.number().positive().optional(),
  })
  .refine((hint): boolean => hint.variant === undefined || (RENDERER_VARIANTS.get(hint.renderer) ?? []).includes(hint.variant), {
    message: "The variant is not one the renderer has.",
    path: ["variant"],
  });

/** A parsed column hint. */
export type ShowcaseColumnHint = z.output<typeof ShowcaseColumnHintSchema>;

/** A column hint as a scenario writes it. */
export type ShowcaseColumnHintInput = z.input<typeof ShowcaseColumnHintSchema>;

/** One tile of a scenario's KPI strip, and, when it rolls up a column, which column and how. */
export const ShowcaseKpiSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  format: ColumnFormatSchema,
  value: KpiValueSchema,
  source: z.object({ columnId: z.string().min(1), aggregation: z.enum(["sum", "count", "average", "min", "max"]) }).optional(),
});

/** A parsed KPI tile. */
export type ShowcaseKpi = z.output<typeof ShowcaseKpiSchema>;

/** A KPI tile as a scenario writes it. */
export type ShowcaseKpiInput = z.input<typeof ShowcaseKpiSchema>;

/** The KPI tiles of a dataset's description, as its demo's KPI strip shows them. */
export function showcaseKpisOf(kpis: readonly z.core.util.JSONType[]): ShowcaseKpi[] {
  return kpis.map((kpi): ShowcaseKpi => ShowcaseKpiSchema.parse(kpi));
}

/** The column hints of a dataset's description. */
export function showcaseColumnHintsOf(columns: readonly z.core.util.JSONType[]): ShowcaseColumnHint[] {
  return columns.map((column): ShowcaseColumnHint => ShowcaseColumnHintSchema.parse(column));
}
