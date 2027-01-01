// The financial preset (PRESETS.md, plan 11.1): budgets, P&L and sales against target, which read as sections with a
// subtotal line under each and a grand total that stays in view. It is the analytics view's features, set up the way a
// statement reads: groups open, a subtotal row after each group, and a sticky grand-total row.
//
// Nested header groups (month, quarter, year to date) need no feature: they are column definitions with `columns`,
// which the analytics view draws as header rows. `formatting` is the renderers' own `format`.

import type { ConditionalRuleInput } from "@repo/ui-kit-logic";
import { aggregation, type AggregationOptions } from "@repo/ui/internal/data-grid/features/aggregation/aggregation";
import { analytics, type AnalyticsOptions } from "@repo/ui/internal/data-grid/features/analytics-panels/analytics";
import { columnSizing, type ColumnSizingOptions } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing";
import { conditionalFormatting } from "@repo/ui/internal/data-grid/features/conditional-formatting/conditional-formatting";
import { grouping, type GroupingOptions } from "@repo/ui/internal/data-grid/features/grouping/grouping";
import { totals, type TotalsOptions } from "@repo/ui/internal/data-grid/features/totals/totals";

import type { DataTableFeature } from "../data-table";

/** The options of {@link financialPreset}: the measures, and each part's own options. */
export interface FinancialPresetOptions extends AggregationOptions {
  readonly grouping?: GroupingOptions;
  /** The totals; by default a subtotal row under each group and a grand total that sticks to the bottom. */
  readonly totals?: TotalsOptions;
  /** The rules that tint cells or rows (a heat-filled attainment, a loss); none by default. */
  readonly rules?: readonly ConditionalRuleInput[];
  /** The key-figure strip (the DataTable's `kpis`) and the chart; off unless given. */
  readonly analytics?: AnalyticsOptions;
  /** How the columns resize; every column, the pivot's too, resizes by default. */
  readonly columnSizing?: ColumnSizingOptions;
}

/** The totals a statement shows: a subtotal row after each group and a sticky grand total. */
const STATEMENT_TOTALS: TotalsOptions = { subtotals: "row", grandTotal: true, sticky: true };

/** Groups with subtotal rows, a sticky grand total and, given them, conditional formatting and the panels. */
export function financialPreset(options: FinancialPresetOptions): DataTableFeature[] {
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
    totals({ ...STATEMENT_TOTALS, ...totalsOptions }),
    ...(analyticsOptions === undefined ? [] : [analytics(analyticsOptions)]),
    ...(rules === undefined ? [] : [conditionalFormatting({ rules })]),
  ];
}
