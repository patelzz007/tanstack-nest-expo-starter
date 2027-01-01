// The grouped view's lines as the view draws them (#51, round 2): the domain's tree lines with their records as the
// table's own rows, and the condition that names a group of rows in memory, so a group's tick selects it by query the
// same way whether a server or the browser grouped the rows.

import { GridAnalyticsAggregatorSchema, type GridFilterCondition, type GridGroupSort } from "@repo/contracts";
import type { AnalyticsLine, AnalyticsSortMeasure, CellScalar, GroupKey, ServerAggregateEntry } from "@repo/ui-kit-logic";
import type { GroupingLevelState } from "@repo/ui/internal/data-grid/features/analytics/analytics-state";
import { z } from "zod";

/** A group as a line of the view draws it: everything but its children. */
export interface ShownGroup {
  readonly id: string;
  readonly field: string;
  readonly key: GroupKey;
  readonly path: readonly GroupKey[];
  readonly depth: number;
  readonly rowCount: number;
  readonly childCount: number;
  readonly conditions: readonly GridFilterCondition[];
  readonly aggregates: readonly ServerAggregateEntry[];
}

/** One line of the view, with its records as the table's rows (`TTableRow`). */
export type ViewLine<TTableRow> =
  | { readonly kind: "group"; readonly group: ShownGroup; readonly expanded: boolean }
  | {
      readonly kind: "row";
      readonly row: TTableRow;
      readonly depth: number;
      readonly path: readonly GroupKey[];
      readonly groupId: string;
    }
  | { readonly kind: "subtotal"; readonly group: ShownGroup }
  | {
      readonly kind: "more";
      readonly path: readonly GroupKey[];
      readonly groupId: string;
      readonly depth: number;
      readonly shown: number;
      readonly total: number;
    };

/** A value an equality condition compares with. */
const EqualityValueSchema = z.union([z.string(), z.number(), z.boolean()]);

/**
 * The condition that matches a group of rows in memory, from its key and one of its rows (`read` gives the row's
 * value): `isEmpty` for the group without a value, else `eq` with the row's own value, or with the key's text when
 * that value is not a string, number or boolean.
 */
export function localGroupCondition<TRow>(
  read: (row: TRow, field: string) => CellScalar,
): (field: string, key: GroupKey, row: TRow | undefined) => GridFilterCondition {
  return (field: string, key: GroupKey, row: TRow | undefined): GridFilterCondition => {
    if (key.kind !== "value") return { kind: "condition", field, operator: "isEmpty" };
    const scalar = EqualityValueSchema.safeParse(row === undefined ? key.value : read(row, field));
    return { kind: "condition", field, operator: "eq", value: scalar.success ? scalar.data : key.value };
  };
}

/** The lines of a tree with its records as the table's rows; a record the table does not hold is left out. */
export function viewLines<TRow, TTableRow>(
  lines: readonly AnalyticsLine<TRow>[],
  rowOf: (row: TRow) => TTableRow | undefined,
): ViewLine<TTableRow>[] {
  return lines.flatMap((line: AnalyticsLine<TRow>): ViewLine<TTableRow>[] => {
    if (line.kind !== "row") return [line];
    const row = rowOf(line.row);
    return row === undefined ? [] : [{ kind: "row", row, depth: line.depth, path: line.path, groupId: line.groupId }];
  });
}

/**
 * A level's own group order, as the domain orders groups in memory: by key, or by one of its measures' aggregates
 * when the measure has that aggregator and a server would compute it too. None for a level with no order of its own.
 */
export function ownLevelSort(level: GroupingLevelState | undefined, measures: readonly AnalyticsSortMeasure[]): GridGroupSort[] {
  const sort = level?.sort;
  if (sort === undefined) return [];
  if (sort.by === "key") return [{ by: "key", direction: sort.direction, nulls: "last" }];
  const measure = measures.find((candidate: AnalyticsSortMeasure): boolean => candidate.id === sort.column);
  const aggregator = GridAnalyticsAggregatorSchema.safeParse(
    measure?.aggregations.find((id: string): boolean => id === sort.aggregator),
  );
  return measure === undefined || !aggregator.success
    ? []
    : [{ by: "aggregate", measure: measure.id, aggregator: aggregator.data, direction: sort.direction, nulls: "last" }];
}
