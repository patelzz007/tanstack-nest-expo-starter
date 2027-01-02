// What "this page" of a server's grouped view exports (#51): the view as it is drawn, read from the analytics answer,
// never computed in the browser. Each group is a header row with its aggregates (the group's first aggregation of each
// column), the open groups hold their next level or their records, a closed group is its header alone, and the grand
// total is the last row. An aggregate is written in the field's own unit (money in whole minor units, as the records
// hold it), so the column's format reads it as it reads a record's value.

import type { AggregateEntryWire, GridAnalyticsChildren, GridAnalyticsGroupRow, GridAnalyticsLevel } from "@repo/contracts";
import type { CellInput, ExportContent, ExportTotalsInput, ExportTreeNode, GroupKey } from "@repo/ui-kit-logic";

import type { GridAnalyticsShown } from "../../grid-runtime";

/** How the groups and the grand total are named. */
export interface AnalyticsExportNames {
  /** A group's name, from its level's column and its key: "Plan: Growth". */
  readonly group: (columnId: string, key: GroupKey) => string;
  /** The grand-total row's header. */
  readonly grandTotal: string;
}

/** What "this page" writes of a grouped view: its group tree, and the grand-total row when the answer has one. */
export interface AnalyticsExport<TRow> {
  readonly content: ExportContent<TRow>;
  readonly totals?: ExportTotalsInput;
}

/** An aggregate as a cell: a number in the field's unit, or empty when there is none to write. */
function aggregateCell(entry: AggregateEntryWire): CellInput {
  const { value } = entry;
  switch (value.kind) {
    case "decimal":
      return Number(value.value);
    case "money":
      return Number(value.minor);
    case "count":
      return value.value;
    case "empty":
    case "division-by-zero":
    case "error":
      return null;
  }
}

/** The first aggregation of each measure, by its column id (a measure's id is its column's). */
function aggregatesOf(entries: readonly AggregateEntryWire[]): ReadonlyMap<string, CellInput> {
  const cells = new Map<string, CellInput>();
  for (const entry of entries) {
    if (!cells.has(entry.measure)) cells.set(entry.measure, aggregateCell(entry));
  }
  return cells;
}

/** The nodes of one page of children at `depth`, each group named by its level's column. */
function nodesOf<TRow>(
  children: GridAnalyticsChildren<TRow>,
  levels: readonly GridAnalyticsLevel[],
  depth: number,
  names: AnalyticsExportNames,
): ExportTreeNode<TRow>[] {
  if (children.kind === "rows") return children.rows.map((row: TRow): ExportTreeNode<TRow> => ({ kind: "row", row }));
  const field = levels.at(depth)?.field ?? "";
  return children.groups.map((group: GridAnalyticsGroupRow<TRow>): ExportTreeNode<TRow> => ({
    kind: "group",
    label: names.group(field, group.key),
    children: group.children === null ? [] : nodesOf(group.children, levels, depth + 1, names),
    aggregates: aggregatesOf(group.aggregates),
    aggregatesAt: "header",
  }));
}

/** The grouped view on screen as an export's content and grand total. */
export function analyticsExportOf<TRow>(shown: GridAnalyticsShown<TRow>, names: AnalyticsExportNames): AnalyticsExport<TRow> {
  const { request, answer } = shown;
  const content: ExportContent<TRow> = { kind: "tree", nodes: nodesOf(answer.children, request.levels, 0, names) };
  return answer.total === null
    ? { content }
    : { content, totals: { label: names.grandTotal, values: aggregatesOf(answer.total.aggregates) } };
}
