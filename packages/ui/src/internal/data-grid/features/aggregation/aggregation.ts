// The aggregation feature (spec §5.5, Phase 5.2). It names the columns a DataTable aggregates, how their cells are
// read (exact decimals, money in integer minor units of one ISO 4217 currency, or categories) and which aggregators
// each one runs, built-in or custom. The numbers come from the domain's aggregation module (big.js, never a float);
// the analytics view shows them in group rows, subtotal rows and the grand-total row, written by `format/`.
// Problems in the options (an unknown currency, an invalid request) are warnings after mount, never a throw; only a
// custom aggregator whose id is taken throws, as the domain's registry does (Phase 0 answer 7).

import {
  AggregationRequestSchema,
  ColumnFormatSchema,
  createAggregatorRegistry,
  gridWarning,
  iso4217CurrencyMinorUnitLookup,
  resolveCurrencyUnit,
  type AggregationRequest,
  type AggregatorRegistry,
  type ColumnFormat,
  type ColumnFormatInput,
  type CurrencyMinorUnitLookup,
  type CurrencyUnit,
  type GridAggregator,
  type GridRoundingMode,
  type GridWarning,
} from "@repo/ui-kit-logic";
import { z } from "zod";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import { DEFAULT_AGGREGATION_LABELS, type AggregationLabels } from "./aggregation-labels";

/** One aggregation of a measure: an aggregator id, or a request with its scale, rounding, base and label. */
export type AggregationInput =
  | string
  | {
      readonly aggregator: string;
      readonly scale?: number;
      readonly rounding?: GridRoundingMode;
      readonly percentOf?: "grand" | "parent";
      /** The aggregate's name in the table, for a custom aggregator say. */
      readonly label?: string;
    };

/** What every measure says. */
interface MeasureOptionsBase {
  /** The id of the column whose cells are aggregated. */
  readonly column: string;
  /** The aggregations every group and total shows for it, the first one most prominently. */
  readonly aggregations: readonly AggregationInput[];
}

/** A column the table aggregates, and how its cells are read. */
export type MeasureOptions =
  | (MeasureOptionsBase & {
      /** Exact decimals: numbers, bigints or decimal text. The default. */
      readonly kind?: "decimal";
      /** The column whose cells weigh each row, for `weightedAverage`. */
      readonly weightColumn?: string;
      /** How the aggregates are written; a plain number by default. */
      readonly format?: ColumnFormatInput;
    })
  | (MeasureOptionsBase & {
      /** Money in whole minor units (`1234` is 12.34 MYR) of one currency. */
      readonly kind: "money";
      /** Any ISO 4217 code (Phase 0 answer 11). */
      readonly currency: string;
      readonly weightColumn?: string;
      /** How the amounts are written (display, negative style); the currency is always the measure's. */
      readonly format?: ColumnFormatInput;
    })
  | (MeasureOptionsBase & {
      /** Categories, compared by their text: only `count` and `distinctCount` apply. */
      readonly kind: "category";
    });

/** How the aggregation feature behaves. */
export interface AggregationOptions {
  readonly measures: readonly MeasureOptions[];
  /** Custom aggregators, by id. An id that is already taken throws. */
  readonly aggregators?: readonly GridAggregator[];
  /** Where money learns a currency's minor units; the ISO 4217 table by default. */
  readonly currencies?: CurrencyMinorUnitLookup;
  readonly labels?: Partial<AggregationLabels>;
}

/** How a measure's cells are read. */
export type AnalyticsMeasureSource =
  | { readonly kind: "decimal" }
  | { readonly kind: "money"; readonly unit: CurrencyUnit }
  | { readonly kind: "category" };

/** One aggregation of a measure, checked, with its name. */
export interface AnalyticsAggregation {
  readonly request: AggregationRequest;
  readonly label: string;
}

/** A measure as the feature resolved it. */
export interface AnalyticsMeasure {
  readonly columnId: string;
  readonly source: AnalyticsMeasureSource;
  readonly weightColumnId: string | null;
  readonly aggregations: readonly AnalyticsAggregation[];
  readonly format: ColumnFormat | undefined;
}

/** What the aggregation feature tells the rest of the grid. */
export interface AggregationConfig {
  readonly measures: readonly AnalyticsMeasure[];
  readonly registry: AggregatorRegistry;
  readonly labels: AggregationLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly aggregation?: AggregationConfig;
  }
}

/** Whether an aggregation is written as a bare aggregator id. */
function isAggregatorId(input: AggregationInput): input is string {
  return z.string().safeParse(input).success;
}

/** The name of a built-in aggregator, read only from the labels' own keys (an id such as `constructor` names none). */
export function aggregatorLabel(labels: AggregationLabels, aggregator: string): string | undefined {
  return Object.hasOwn(labels.aggregators, aggregator) ? labels.aggregators[aggregator] : undefined;
}

/** A measure's aggregations, checked; the ones that are not valid requests are left out with a warning. */
function resolveAggregations(
  measure: MeasureOptions,
  labels: AggregationLabels,
  problems: GridWarning[],
): AnalyticsAggregation[] {
  return measure.aggregations.flatMap((input: AggregationInput): AnalyticsAggregation[] => {
    const written: Exclude<AggregationInput, string> = isAggregatorId(input) ? { aggregator: input } : input;
    const parsed = AggregationRequestSchema.safeParse({
      aggregator: written.aggregator,
      scale: written.scale,
      rounding: written.rounding,
      percentOf: written.percentOf,
    });
    if (!parsed.success) {
      problems.push(
        gridWarning(
          "invalid-option",
          "aggregation",
          `The aggregation "${written.aggregator}" of the column "${measure.column}" is not a valid request; it is left out.`,
        ),
      );
      return [];
    }
    const label = written.label ?? aggregatorLabel(labels, parsed.data.aggregator) ?? parsed.data.aggregator;
    return [{ request: parsed.data, label }];
  });
}

/** How a measure's cells are read, or `null` (with a warning) when its currency is not known. */
function resolveSource(
  measure: MeasureOptions,
  currencies: CurrencyMinorUnitLookup,
  problems: GridWarning[],
): AnalyticsMeasureSource | null {
  switch (measure.kind) {
    case "category":
      return { kind: "category" };
    case "money": {
      const unit = resolveCurrencyUnit(measure.currency, currencies);
      if (!unit.ok) {
        problems.push(
          gridWarning(
            "invalid-option",
            "aggregation",
            `The column "${measure.column}" is money in "${measure.currency}", which is not a known ISO 4217 currency; it is not aggregated.`,
          ),
        );
        return null;
      }
      return { kind: "money", unit: unit.value };
    }
    default:
      return { kind: "decimal" };
  }
}

/** A measure's format, or `undefined` (with a warning) when it is not a valid column format. */
function resolveFormat(measure: MeasureOptions, problems: GridWarning[]): ColumnFormat | undefined {
  if (measure.kind === "category" || measure.format === undefined) {
    return undefined;
  }
  const parsed = ColumnFormatSchema.safeParse(measure.format);
  if (!parsed.success) {
    problems.push(
      gridWarning(
        "invalid-option",
        "aggregation",
        `The format of the column "${measure.column}" is not valid; the default is used.`,
      ),
    );
    return undefined;
  }
  return parsed.data;
}

/** The measures, checked: duplicates of a column, unknown currencies and invalid requests warn and are left out. */
export function resolveMeasures(
  measures: readonly MeasureOptions[],
  labels: AggregationLabels,
  currencies: CurrencyMinorUnitLookup,
  problems: GridWarning[],
): AnalyticsMeasure[] {
  const seen = new Set<string>();
  return measures.flatMap((measure: MeasureOptions): AnalyticsMeasure[] => {
    if (seen.has(measure.column)) {
      problems.push(
        gridWarning("invalid-option", "aggregation", `The column "${measure.column}" is aggregated twice; the first is used.`),
      );
      return [];
    }
    seen.add(measure.column);
    const source = resolveSource(measure, currencies, problems);
    const aggregations = resolveAggregations(measure, labels, problems);
    if (source === null || aggregations.length === 0) {
      return [];
    }
    return [
      {
        columnId: measure.column,
        source,
        weightColumnId: measure.kind === "category" ? null : (measure.weightColumn ?? null),
        aggregations,
        format: resolveFormat(measure, problems),
      },
    ];
  });
}

/** Aggregates of columns (sum, average, minimum, maximum, counts, median, shares, running totals, weighted, custom). */
export function aggregation(options: AggregationOptions): GridFeature {
  return localisedGridFeature(
    (pack): AggregationLabels => {
      const base = pack?.aggregation ?? DEFAULT_AGGREGATION_LABELS;
      return { ...base, ...options.labels, aggregators: { ...base.aggregators, ...options.labels?.aggregators } };
    },
    (labels: AggregationLabels): GridFeature => {
      const problems: GridWarning[] = [];
      const measures = resolveMeasures(options.measures, labels, options.currencies ?? iso4217CurrencyMinorUnitLookup, problems);
      return {
        id: "aggregation",
        requires: [],
        tableFeatures: {},
        config: { aggregation: { measures, registry: createAggregatorRegistry(options.aggregators), labels } },
        setup: ({ warnings }): undefined => {
          for (const problem of problems) warnings.warn(problem);
          return undefined;
        },
      };
    },
  );
}
