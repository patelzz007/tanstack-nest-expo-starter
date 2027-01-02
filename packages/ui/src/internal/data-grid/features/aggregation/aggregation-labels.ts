// The aggregation feature's copy, in English by default; a grid passes its own through `aggregation({ labels })`.

/** The copy of the aggregation feature. */
export interface AggregationLabels {
  /** The name of each built-in aggregator; a custom one is named by its measure's `labels` or its id. */
  readonly aggregators: Readonly<Record<string, string>>;
  /** What a screen reader hears for one aggregate, such as "Sum of Amount". */
  readonly aggregateOf: (aggregator: string, column: string) => string;
  /** Shown for an aggregate with nothing to aggregate. */
  readonly empty: string;
  readonly emptyName: string;
  /** Shown for a ratio whose base is zero. */
  readonly divisionByZero: string;
  readonly divisionByZeroName: string;
  /** Shown for an aggregate that failed; its message is the title. */
  readonly error: string;
  /** Shown for an aggregate the column's format cannot write. */
  readonly invalid: string;
}

/** The English copy. */
export const DEFAULT_AGGREGATION_LABELS: AggregationLabels = {
  aggregators: {
    sum: "Sum",
    average: "Average",
    min: "Minimum",
    max: "Maximum",
    count: "Count",
    distinctCount: "Distinct",
    median: "Median",
    percentOfTotal: "% of total",
    runningTotal: "Running total",
    weightedAverage: "Weighted average",
  },
  aggregateOf: (aggregator: string, column: string): string => `${aggregator} of ${column}`,
  empty: "—",
  emptyName: "No value",
  divisionByZero: "n/a",
  divisionByZeroName: "Not defined: the base is zero",
  error: "Error",
  invalid: "Invalid",
};

/** The name of a built-in aggregator, read only from the labels' own keys (an id such as `constructor` names none). */
export function aggregatorLabel(labels: AggregationLabels, aggregator: string): string | undefined {
  return Object.hasOwn(labels.aggregators, aggregator) ? labels.aggregators[aggregator] : undefined;
}
