// The grouped view's lines as the view draws them (#51, round 2): the lines of the server's tree, with its records as
// the table's own rows.

import type { GridFilterCondition } from "@repo/contracts";
import type { AnalyticsLine, GroupKey, ServerAggregateEntry } from "@repo/ui-kit-logic";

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
