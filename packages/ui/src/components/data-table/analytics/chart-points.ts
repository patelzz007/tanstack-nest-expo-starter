// The bars of the chart panel: the top-level groups' aggregate of one measure. The height is a plotted number; the
// text is the exact written total, from the formatting domain, so the two never disagree on what a person reads.

import {
  aggregateDisplayText,
  findAggregate,
  formatAggregateValue,
  minorUnitsToDecimalString,
  type AggregateValue,
  type GroupNode,
} from "@repo/ui-kit-logic";
import type { AggregationLabels } from "@repo/ui/internal/data-grid/features/aggregation/aggregation-labels";
import type { AnalyticsChartOptions, AnalyticsLabels } from "@repo/ui/internal/data-grid/features/analytics-panels/analytics";
import type {
  AppliedGroupLevel,
  AppliedMeasure,
  GridRow,
} from "@repo/ui/internal/data-grid/features/analytics/use-grouped-model";
import type { RowData } from "@tanstack/react-table";

import type { GroupChartPoint } from "./group-chart";

/** The height a value is plotted at, or `null` (a gap) for one that is not a number. */
export function plottedValue(value: AggregateValue): number | null {
  switch (value.kind) {
    case "decimal":
      return Number(value.value.toString());
    case "money":
      return Number(minorUnitsToDecimalString(value.value.minor, value.value.unit.exponent));
    case "count":
      return value.value;
    case "empty":
    case "division-by-zero":
    case "error":
      return null;
  }
}

/** One bar per group: its name, the plotted height and the exact text of `aggregator` of `measure`. */
export function chartPoints<TData extends RowData>(
  groups: readonly GroupNode<GridRow<TData>>[],
  measure: AppliedMeasure,
  aggregator: string,
  nameOf: (node: GroupNode<GridRow<TData>>) => string,
  labels: AggregationLabels,
  locale: string,
): GroupChartPoint[] {
  return groups.map((node) => {
    const value = findAggregate(node.aggregates, measure.columnId, aggregator) ?? { kind: "empty" };
    const display = formatAggregateValue(value, { aggregator, format: measure.format, locale });
    return {
      key: node.id,
      name: nameOf(node),
      value: plottedValue(value),
      text: aggregateDisplayText(display, {
        empty: labels.empty,
        divisionByZero: labels.divisionByZero,
        error: labels.error,
        invalid: labels.invalid,
      }),
    };
  });
}

/** What the chart panel draws: its bars, its title and measure name, or why there is nothing to chart. */
export interface ChartPanelModel {
  readonly points: readonly GroupChartPoint[];
  readonly title: string;
  readonly measure: string;
  readonly emptyReason: string | null;
}

/** What {@link chartPanelModel} reads. */
export interface ChartPanelInput<TData extends RowData> {
  readonly chart: AnalyticsChartOptions;
  readonly measures: readonly AppliedMeasure[];
  readonly levels: readonly AppliedGroupLevel[];
  readonly groups: readonly GroupNode<GridRow<TData>>[];
  readonly nameOf: (node: GroupNode<GridRow<TData>>) => string;
  readonly labels: AnalyticsLabels;
  readonly aggregationLabels: AggregationLabels;
  readonly locale: string;
}

/** The chart of the chosen measure (the first, by default) over the top-level groups, or why there is none. */
export function chartPanelModel<TData extends RowData>(input: ChartPanelInput<TData>): ChartPanelModel {
  const { chart, labels } = input;
  const measure = input.measures.find((item) => chart.column === undefined || item.columnId === chart.column);
  const aggregation = measure?.aggregations.find(
    (item) => chart.aggregator === undefined || item.request.aggregator === chart.aggregator,
  );
  if (measure === undefined || aggregation === undefined) {
    return { points: [], title: labels.showChart, measure: "", emptyReason: labels.chartNeedsMeasure };
  }
  const level = input.levels.at(0);
  if (level === undefined) {
    return { points: [], title: labels.showChart, measure: measure.label, emptyReason: labels.chartNeedsGroups };
  }
  const aggregator = aggregation.request.aggregator;
  return {
    points: chartPoints(input.groups, measure, aggregator, input.nameOf, input.aggregationLabels, input.locale),
    title: labels.chartTitle(input.aggregationLabels.aggregateOf(aggregation.label, measure.label), level.label),
    measure: measure.label,
    emptyReason: null,
  };
}
