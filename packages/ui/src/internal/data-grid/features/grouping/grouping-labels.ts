// The grouping feature's copy, in English by default; a grid passes its own through `grouping({ labels })`.

import type { GroupComparisonOperator } from "@repo/ui-kit-logic";

import { formatRowCount } from "../row-selection/row-selection-labels";

/** The copy of the grouping feature. */
export interface GroupingLabels {
  /** The group-by control's button. */
  readonly groupBy: string;
  /** The button's text when the rows are grouped, such as "Grouped by Region, Product". */
  readonly groupedBy: (columns: readonly string[]) => string;
  /** The heading of the levels in the control. */
  readonly levels: string;
  /** Said in the control when no level is chosen. */
  readonly noLevels: string;
  /** The select that adds a level. */
  readonly addLevel: string;
  /** The first, empty option of a select. */
  readonly choose: string;
  readonly removeLevel: (column: string) => string;
  readonly moveEarlier: (column: string) => string;
  readonly moveLater: (column: string) => string;
  /** The select of how one level orders its groups. */
  readonly levelOrder: (column: string) => string;
  readonly keyAscending: string;
  readonly keyDescending: string;
  readonly aggregateDescending: (aggregate: string) => string;
  readonly aggregateAscending: (aggregate: string) => string;
  readonly expandAll: string;
  readonly collapseAll: string;
  /** The name of a group's toggle. */
  readonly expandGroup: (group: string) => string;
  readonly collapseGroup: (group: string) => string;
  /** A group's key and its column, such as "Region: North". */
  readonly groupName: (column: string, key: string) => string;
  /** The key of the group of rows with no value. */
  readonly noValue: string;
  /** The key of the group of rows whose value is blank text. */
  readonly blank: string;
  readonly rowCount: (count: number) => string;
  /** The heading of the group filters in the control. */
  readonly groupFilters: string;
  readonly noGroupFilters: string;
  readonly filterAggregate: string;
  readonly filterOperator: string;
  readonly filterValue: string;
  readonly filterLevel: string;
  readonly addFilter: string;
  readonly removeFilter: (filter: string) => string;
  /** Why a typed value was not added as a filter. */
  readonly invalidFilterValue: string;
  readonly operators: Readonly<Record<GroupComparisonOperator, string>>;
  /** The notice of groups a filter hid, so nothing leaves the table unsaid. */
  readonly hiddenGroups: (groups: number, rows: number) => string;
  /** The announcement after the levels change. */
  readonly announceGrouping: (columns: readonly string[]) => string;
  /** A group's checkbox, which selects every record the group matches, loaded or not. */
  readonly selectGroup: (group: string) => string;
  /** The header's checkbox in a grouped view: every matching record. */
  readonly selectEverything: string;
  /** The button under a page of a group's children: `shown` of `total` are shown. */
  readonly showMore: (shown: number, total: number) => string;
  /** Said when a selection is too complex to act on by query, so the tick is not kept. */
  readonly selectionTooComplex: string;
}

/** "1 row", "3 rows". */
function rows(count: number): string {
  return count === 1 ? "1 row" : `${formatRowCount(count)} rows`;
}

/** The English copy. */
export const DEFAULT_GROUPING_LABELS: GroupingLabels = {
  groupBy: "Group by",
  groupedBy: (columns: readonly string[]): string => `Grouped by ${columns.join(", ")}`,
  levels: "Group rows by",
  noLevels: "The rows are not grouped.",
  addLevel: "Add a level",
  choose: "Choose…",
  removeLevel: (column: string): string => `Stop grouping by ${column}`,
  moveEarlier: (column: string): string => `Move ${column} up a level`,
  moveLater: (column: string): string => `Move ${column} down a level`,
  levelOrder: (column: string): string => `Order of ${column} groups`,
  keyAscending: "By name, A to Z",
  keyDescending: "By name, Z to A",
  aggregateDescending: (aggregate: string): string => `By ${aggregate}, highest first`,
  aggregateAscending: (aggregate: string): string => `By ${aggregate}, lowest first`,
  expandAll: "Expand all",
  collapseAll: "Collapse all",
  expandGroup: (group: string): string => `Expand ${group}`,
  collapseGroup: (group: string): string => `Collapse ${group}`,
  groupName: (column: string, key: string): string => `${column}: ${key}`,
  noValue: "(No value)",
  blank: "(Blank)",
  rowCount: rows,
  groupFilters: "Show only groups where",
  noGroupFilters: "Every group is shown.",
  filterAggregate: "Aggregate",
  filterOperator: "Comparison",
  filterValue: "Value",
  filterLevel: "Level",
  addFilter: "Add filter",
  removeFilter: (filter: string): string => `Remove the filter ${filter}`,
  invalidFilterValue: "Enter a number, such as 100 or -2.5.",
  operators: { eq: "=", ne: "≠", gt: ">", gte: "≥", lt: "<", lte: "≤" },
  hiddenGroups: (groups: number, count: number): string =>
    `${groups === 1 ? "1 group" : `${formatRowCount(groups)} groups`} (${rows(count)}) hidden by the group filters`,
  announceGrouping: (columns: readonly string[]): string =>
    columns.length === 0 ? "Rows are no longer grouped" : `Rows grouped by ${columns.join(", then ")}`,
  selectGroup: (group: string): string => `Select every row in ${group}`,
  selectEverything: "Select every matching row",
  showMore: (shown: number, total: number): string => `Show more (${formatRowCount(shown)} of ${formatRowCount(total)} shown)`,
  selectionTooComplex: "That selection is too complex to act on at once. Pick fewer groups, or act on them in turns.",
};
