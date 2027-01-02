// The analytics presets (spec §5.5, §5.9): the feature lists an analytical table and a pivot usually want, in one
// call. Each is a plain list of features, so a consumer can add to it or leave a part out.

import type { ConditionalRuleInput } from "@repo/ui-kit-logic";
import { aggregation, type AggregationOptions } from "@repo/ui/internal/data-grid/features/aggregation/aggregation";
import { analytics, type AnalyticsOptions } from "@repo/ui/internal/data-grid/features/analytics-panels/analytics";
import { conditionalFormatting } from "@repo/ui/internal/data-grid/features/conditional-formatting/conditional-formatting";
import { grouping, type GroupingOptions } from "@repo/ui/internal/data-grid/features/grouping/grouping";
import { pivoting, type PivotingOptions } from "@repo/ui/internal/data-grid/features/pivoting/pivoting";
import { totals, type TotalsOptions } from "@repo/ui/internal/data-grid/features/totals/totals";

import type { DataTableFeature } from "../data-table";

/** The options of {@link analyticsPreset}. */
export interface AnalyticsPresetOptions extends AggregationOptions {
  readonly grouping?: GroupingOptions;
  readonly totals?: TotalsOptions;
  /** Conditional formatting rules; none by default. */
  readonly rules?: readonly ConditionalRuleInput[];
  /** The key-figure strip and the chart panel; the chart is on by default. */
  readonly analytics?: AnalyticsOptions;
}

/** Grouping, aggregation, totals, the chart panel and, given rules, conditional formatting. */
export function analyticsPreset(options: AnalyticsPresetOptions): DataTableFeature[] {
  const { grouping: groupingOptions, totals: totalsOptions, rules, analytics: analyticsOptions, ...aggregationOptions } = options;
  return [
    grouping(groupingOptions),
    aggregation(aggregationOptions),
    totals(totalsOptions),
    analytics(analyticsOptions ?? { chart: true }),
    ...(rules === undefined ? [] : [conditionalFormatting({ rules })]),
  ];
}

/** The options of {@link pivotPreset}. */
export interface PivotPresetOptions extends PivotingOptions {
  /** The measures, so money pivots in its currency; without them every value column reads as a number. */
  readonly aggregation?: AggregationOptions;
}

/** A table that opens in its pivot view, with the measures it aggregates. */
export function pivotPreset(options: PivotPresetOptions = {}): DataTableFeature[] {
  const { aggregation: aggregationOptions, ...pivotingOptions } = options;
  return [
    ...(aggregationOptions === undefined ? [] : [aggregation(aggregationOptions)]),
    pivoting({ initialView: "pivot", ...pivotingOptions }),
  ];
}
