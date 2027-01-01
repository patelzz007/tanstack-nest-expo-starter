// The scorecard preset (PRESETS.md, plan 11.1): KPI and SLA scorecards, which lead with their key figures and read as
// sections (an area, a team, a country) with a subtotal in each section's header. It is the analytics view's features
// with the key-figure strip on and the chart off: the consumer passes `kpis` to the DataTable for the strip.
//
// PRESETS.md's row also names `expanding` and `summaryBand`: a section's open and closed state is the grouping's own,
// and the key-figure strip of `analytics()` is the summary band, so neither is a separate feature here.

import type { ConditionalRuleInput } from "@repo/ui-kit-logic";
import { aggregation, type AggregationOptions } from "@repo/ui/internal/data-grid/features/aggregation/aggregation";
import { analytics, type AnalyticsOptions } from "@repo/ui/internal/data-grid/features/analytics-panels/analytics";
import { columnSizing, type ColumnSizingOptions } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing";
import { conditionalFormatting } from "@repo/ui/internal/data-grid/features/conditional-formatting/conditional-formatting";
import { grouping, type GroupingOptions } from "@repo/ui/internal/data-grid/features/grouping/grouping";
import { totals, type TotalsOptions } from "@repo/ui/internal/data-grid/features/totals/totals";

import type { DataTableFeature } from "../data-table";

/** The options of {@link scorecardPreset}: the measures, and each part's own options. */
export interface ScorecardPresetOptions extends AggregationOptions {
  readonly grouping?: GroupingOptions;
  /** The totals; a grand total and each section's subtotal in its header by default. */
  readonly totals?: TotalsOptions;
  /** The rules that flag a cell or a row (a missed SLA, a cure notice); none by default. */
  readonly rules?: readonly ConditionalRuleInput[];
  /** The panels; the key-figure strip shows the DataTable's `kpis`, and the chart is off unless asked for. */
  readonly analytics?: AnalyticsOptions;
  /** How the columns resize; every column, the pivot's too, resizes by default. */
  readonly columnSizing?: ColumnSizingOptions;
}

/** Sections with subtotals, a grand total, the key-figure strip and, given rules, conditional formatting. */
export function scorecardPreset(options: ScorecardPresetOptions): DataTableFeature[] {
  const {
    grouping: groupingOptions,
    totals: totalsOptions,
    rules,
    analytics: analyticsOptions,
    columnSizing: sizingOptions,
    ...aggregationOptions
  } = options;
  return [
    grouping(groupingOptions),
    aggregation(aggregationOptions),
    columnSizing(sizingOptions),
    totals(totalsOptions),
    analytics(analyticsOptions ?? { chart: false }),
    ...(rules === undefined ? [] : [conditionalFormatting({ rules })]),
  ];
}
