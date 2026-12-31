// What every scenario's dataset is: the scenario it serves, a row schema, a seeded generator with a default and a
// largest size, column hints (the renderer, format and aggregation each column wants), KPI values for a KPI strip and,
// for a spreadsheet scenario, a workbook of formulas. The demos wave builds the examples from these; nothing here
// renders. Hints name only renderer, format and aggregation keys that exist; a renderer still to come is named in
// `planned`, beside the existing one a demo uses until then.

import { ColumnFormatSchema, KpiValueSchema } from "@repo/ui-kit-logic";
import { z } from "zod";

import { createSampleRandom, mixSeed, seedOf, type SampleRandom } from "./sample-random";
import { eagerRows, lazyRows, type SampleRows } from "./sample-rows";
import type { SampleWorkbook } from "./sample-workbook";

/** The renderer keys of `@repo/ui`'s cell registry (`DATA_TABLE_CELL_RENDERER_KEYS`; a test keeps the two equal). */
export const SampleRendererKeySchema = z.enum([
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
]);

/** A renderer key. */
export type SampleRendererKey = z.output<typeof SampleRendererKeySchema>;

/** The variants each renderer has today, from its config type in `@repo/ui`. */
const RENDERER_VARIANTS: ReadonlyMap<SampleRendererKey, readonly string[]> = new Map([
  ["sparkline", ["line", "area", "bars"]],
  ["bar", ["value", "diverging"]],
  ["progress", ["bar", "ring"]],
  ["rating", ["stars", "numeric"]],
]);

/** The renderers and variants `PRESETS.md` plans that do not exist yet; a hint names one in `planned`. */
export const SamplePlannedRendererSchema = z.enum([
  "check",
  "rank",
  "chips",
  "strip",
  "progress:gauge",
  "sparkline:dots",
  "sparkline:range-band",
  "sparkline:dot-matrix",
  "bar:bullet",
  "bar:split",
  "bar:stacked",
]);

/** The ids of the built-in aggregators of `@repo/ui-kit-logic` (`BUILT_IN_AGGREGATOR_IDS`; a test keeps them equal). */
export const SampleAggregationSchema = z.enum([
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
export type SampleAggregation = z.output<typeof SampleAggregationSchema>;

/** One column as a scenario wants it. */
export const SampleColumnHintSchema = z
  .object({
    /** The row's field. With `repeat`, the field is a map from each repeated column's key to its value. */
    id: z.string().regex(/^[a-z][A-Za-z0-9]*$/u),
    header: z.string().min(1),
    renderer: SampleRendererKeySchema,
    variant: z.string().min(1).optional(),
    planned: SamplePlannedRendererSchema.optional(),
    format: ColumnFormatSchema.optional(),
    aggregation: SampleAggregationSchema.optional(),
    pin: z.enum(["left", "right"]).optional(),
    editable: z.boolean().default(false),
    /** One column per entry of this exported list (days, months, brands): the name of the export that lists them. */
    repeat: z.string().min(1).optional(),
  })
  .refine((hint): boolean => hint.variant === undefined || (RENDERER_VARIANTS.get(hint.renderer) ?? []).includes(hint.variant), {
    message: "The variant is not one the renderer has.",
    path: ["variant"],
  });

/** A parsed column hint. */
export type SampleColumnHint = z.output<typeof SampleColumnHintSchema>;

/** A column hint as a scenario writes it. */
export type SampleColumnHintInput = z.input<typeof SampleColumnHintSchema>;

/** One tile of a scenario's KPI strip, and, when it rolls up a column, which column and how. */
export const SampleKpiSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  format: ColumnFormatSchema,
  value: KpiValueSchema,
  source: z.object({ columnId: z.string().min(1), aggregation: z.enum(["sum", "count", "average", "min", "max"]) }).optional(),
});

/** A parsed KPI tile. */
export type SampleKpi = z.output<typeof SampleKpiSchema>;

/** A KPI tile as a scenario writes it. */
export type SampleKpiInput = z.input<typeof SampleKpiSchema>;

/** The presets of `PRESETS.md`. */
export type SamplePresetName =
  | "records"
  | "analytics"
  | "financial"
  | "scorecard"
  | "matrix"
  | "reviewQueue"
  | "planning"
  | "inventory"
  | "crm";

/** The scenario a dataset serves: its catalogue number, its title, its public component and its preset. */
export interface SampleScenario {
  /** The kebab-case id, also the dataset's seed text. */
  readonly id: string;
  /** `1`…`30` in the ReUI Advanced catalogue's order, `E1`…`E12` for the extra ones (spec §8.2). */
  readonly number: string;
  readonly title: string;
  readonly catalogue: "advanced" | "extra";
  readonly entry: "DataTable" | "Spreadsheet";
  readonly preset: SamplePresetName;
}

/** Which rows to make: another seed, or another number of rows. */
export interface SampleOptions {
  readonly seed?: number;
  readonly size?: number;
}

/** What a scenario module writes. */
interface SampleDatasetDefinitionBase<TRow> {
  readonly scenario: SampleScenario;
  readonly rowSchema: z.ZodType<TRow>;
  readonly rowId: (row: TRow) => string;
  readonly defaultSize: number;
  /** The most rows `rows` makes; a larger size is clamped (spec §10: bounded sizes). */
  readonly maxSize: number;
  readonly columns: readonly SampleColumnHintInput[];
  readonly kpis?: (rows: readonly TRow[]) => readonly SampleKpiInput[];
  readonly workbook?: (random: SampleRandom) => SampleWorkbook;
}

/** A dataset made all at once, by one stream. */
interface EagerSampleDatasetDefinition<TRow> extends SampleDatasetDefinitionBase<TRow> {
  readonly mode: "eager";
  readonly generate: (random: SampleRandom, size: number) => TRow[];
}

/** A dataset made a row at a time, each row from its own stream. */
interface LazySampleDatasetDefinition<TRow> extends SampleDatasetDefinitionBase<TRow> {
  readonly mode: "lazy";
  readonly rowAt: (random: SampleRandom, index: number) => TRow;
}

/** A scenario's definition. */
export type SampleDatasetDefinition<TRow> = EagerSampleDatasetDefinition<TRow> | LazySampleDatasetDefinition<TRow>;

/** A scenario's dataset, ready for a demo. */
export interface SampleDataset<TRow> {
  readonly scenario: SampleScenario;
  /** The default seed: `seedOf(scenario.id)`. */
  readonly seed: number;
  readonly defaultSize: number;
  readonly maxSize: number;
  readonly lazy: boolean;
  readonly rowSchema: z.ZodType<TRow>;
  readonly rowId: (row: TRow) => string;
  /** The rows for a seed and a size (the defaults when left out). Same options, same rows. */
  readonly rows: (options?: SampleOptions) => SampleRows<TRow>;
  readonly columns: readonly SampleColumnHint[];
  /** The KPI strip for these rows (none for a scenario without one), computed from the rows themselves. */
  readonly kpis: (rows: readonly TRow[]) => readonly SampleKpi[];
  /** The scenario's workbook for a seed, or `null` for a scenario without formulas. */
  readonly workbook: ((options?: SampleOptions) => SampleWorkbook) | null;
}

/** A size clamped to `0…max`; the default for anything that is not a finite number. */
function clampSize(size: number | undefined, fallback: number, max: number): number {
  if (size === undefined || !Number.isFinite(size)) {
    return fallback;
  }
  return Math.min(Math.max(0, Math.floor(size)), max);
}

/** The streams of one row of a lazy dataset: the row's own seed, mixed from the dataset's seed and the index. */
function rowStream(seed: number, index: number): SampleRandom {
  return createSampleRandom(mixSeed(seed, index));
}

/**
 * A scenario's dataset from its definition. The column hints are parsed here, at import, so a hint naming a renderer,
 * variant, format or aggregation that does not exist fails at once.
 */
export function defineSampleDataset<TRow>(definition: SampleDatasetDefinition<TRow>): SampleDataset<TRow> {
  const seed = seedOf(definition.scenario.id);
  const columns = z.array(SampleColumnHintSchema).parse(definition.columns);
  const kpisOf = definition.kpis;
  const workbookOf = definition.workbook;
  const rows = (options: SampleOptions = {}): SampleRows<TRow> => {
    const size = clampSize(options.size, definition.defaultSize, definition.maxSize);
    const streamSeed = options.seed ?? seed;
    if (definition.mode === "eager") {
      return eagerRows(definition.generate(createSampleRandom(streamSeed), size));
    }
    const { rowAt } = definition;
    return lazyRows(size, (index): TRow => rowAt(rowStream(streamSeed, index), index));
  };
  return {
    scenario: definition.scenario,
    seed,
    defaultSize: definition.defaultSize,
    maxSize: definition.maxSize,
    lazy: definition.mode === "lazy",
    rowSchema: definition.rowSchema,
    rowId: definition.rowId,
    rows,
    columns,
    kpis: (list): readonly SampleKpi[] => (kpisOf === undefined ? [] : z.array(SampleKpiSchema).parse(kpisOf(list))),
    workbook:
      workbookOf === undefined
        ? null
        : (options: SampleOptions = {}): SampleWorkbook => workbookOf(createSampleRandom(options.seed ?? seed).fork("workbook")),
  };
}
