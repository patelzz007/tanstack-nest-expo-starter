// The English copy of the pivot view. Every string a person reads or hears is here, so a consumer can replace it.

import type { GroupComparisonOperator } from "@repo/ui-kit-logic";

import { formatRowCount } from "../row-selection/row-selection-labels";

/** The copy of the pivot view. */
export interface PivotLabels {
  readonly view: string;
  readonly tableView: string;
  readonly pivotView: string;
  readonly settings: string;
  readonly rows: string;
  readonly columns: string;
  readonly values: string;
  readonly totals: string;
  readonly noDimensions: string;
  readonly noValues: string;
  readonly addDimension: string;
  readonly choose: string;
  readonly addValue: string;
  readonly valueField: string;
  readonly valueAggregator: string;
  readonly remove: (name: string) => string;
  readonly moveEarlier: (name: string) => string;
  readonly moveLater: (name: string) => string;
  readonly order: (name: string) => string;
  readonly keyAscending: string;
  readonly keyDescending: string;
  readonly valueDescending: (aggregate: string) => string;
  readonly valueAscending: (aggregate: string) => string;
  readonly rowTotals: string;
  readonly columnTotals: string;
  readonly grandTotal: string;
  readonly total: string;
  readonly allRecords: string;
  readonly expand: (name: string) => string;
  readonly collapse: (name: string) => string;
  readonly otherColumns: (count: number) => string;
  readonly truncated: (shown: number, total: number, hiddenRecords: number) => string;
  readonly serverTruncated: (groups: number) => string;
  readonly chooseValue: string;
  readonly loading: string;
  readonly failed: string;
  /** Why there is no pivot when the table's source computes none. */
  readonly noSource: string;
  readonly retry: string;
  readonly valueFilters: string;
  readonly noValueFilters: string;
  readonly filterAggregate: string;
  readonly filterOperator: string;
  readonly filterValue: string;
  readonly addFilter: string;
  readonly removeFilter: (filter: string) => string;
  readonly invalidFilterValue: string;
  readonly hiddenByFilters: (records: number) => string;
  readonly operators: Readonly<Record<GroupComparisonOperator, string>>;
  readonly noValue: string;
  readonly blank: string;
  readonly caption: (rows: readonly string[], columns: readonly string[]) => string;
}

/** "1 record", "3 records". */
function records(count: number): string {
  return count === 1 ? "1 record" : `${formatRowCount(count)} records`;
}

/** The English copy. */
export const DEFAULT_PIVOT_LABELS: PivotLabels = {
  view: "View",
  tableView: "Table",
  pivotView: "Pivot",
  settings: "Pivot settings",
  rows: "Rows",
  columns: "Columns",
  values: "Values",
  totals: "Totals",
  noDimensions: "None yet.",
  noValues: "Add a value to aggregate.",
  addDimension: "Add a field",
  choose: "Choose…",
  addValue: "Add value",
  valueField: "Field",
  valueAggregator: "Aggregation",
  remove: (name: string): string => `Remove ${name}`,
  moveEarlier: (name: string): string => `Move ${name} earlier`,
  moveLater: (name: string): string => `Move ${name} later`,
  order: (name: string): string => `Order of ${name}`,
  keyAscending: "By name, A to Z",
  keyDescending: "By name, Z to A",
  valueDescending: (aggregate: string): string => `By ${aggregate}, highest first`,
  valueAscending: (aggregate: string): string => `By ${aggregate}, lowest first`,
  rowTotals: "Row totals",
  columnTotals: "Column totals",
  grandTotal: "Grand total",
  total: "Total",
  allRecords: "All records",
  expand: (name: string): string => `Expand ${name}`,
  collapse: (name: string): string => `Collapse ${name}`,
  otherColumns: (count: number): string => (count === 1 ? "1 more column" : `${formatRowCount(count)} more columns`),
  truncated: (shown: number, total: number, hiddenRecords: number): string =>
    `Showing ${String(shown)} of ${String(total)} columns. The other columns hold ${records(hiddenRecords)}, summed under “more columns”.`,
  serverTruncated: (groups: number): string =>
    `The server left out ${formatRowCount(groups)} ${groups === 1 ? "group" : "groups"} past its limit; narrow the query to see every group.`,
  chooseValue: "Add a value in the pivot settings to see the cross-tab.",
  loading: "Loading the pivot…",
  failed: "The pivot could not be loaded.",
  noSource: "This table's source does not compute pivots: give the table an analytics source.",
  retry: "Try again",
  valueFilters: "Value filters",
  noValueFilters: "Every row group is shown.",
  filterAggregate: "Aggregate",
  filterOperator: "Comparison",
  filterValue: "Value",
  addFilter: "Add filter",
  removeFilter: (filter: string): string => `Remove the filter ${filter}`,
  invalidFilterValue: "Enter a number, such as 100 or -2.5.",
  hiddenByFilters: (count: number): string => `${records(count)} hidden by the filters.`,
  operators: { eq: "=", ne: "≠", gt: ">", gte: "≥", lt: "<", lte: "≤" },
  noValue: "(No value)",
  blank: "(Blank)",
  caption: (rows: readonly string[], columns: readonly string[]): string =>
    `Pivot of ${rows.length === 0 ? "all records" : rows.join(", ")} by ${columns.length === 0 ? "nothing" : columns.join(", ")}`,
};
