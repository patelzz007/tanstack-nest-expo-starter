// Expand and collapse: the group tree as the list of lines a grid draws. A collapsed group shows its header line only;
// an expanded one shows its child groups, or its rows at the deepest level, and, when asked, a subtotal line after
// them. Collapsing hides lines, never data: the header still carries the group's row count and subtotals.

import type { GroupNode } from "./group-rows";

/** One line of a grouped grid: a group's header, one of its rows, or the subtotal line that closes an open group. */
export type GroupDisplayLine<TRow> =
  | { readonly kind: "group"; readonly node: GroupNode<TRow>; readonly expanded: boolean }
  | { readonly kind: "row"; readonly row: TRow; readonly rowIndex: number; readonly depth: number; readonly groupId: string }
  | { readonly kind: "subtotal"; readonly node: GroupNode<TRow> };

/** How the lines are listed. */
export interface GroupDisplayOptions {
  /** Whether an open group ends with a subtotal line (a closed group's header carries its subtotals already). */
  readonly subtotals?: boolean;
  /**
   * How many grouping levels there are. Only a group of the deepest level lists its rows: a group above it whose
   * child groups a `having` filter hid lists nothing, since those rows are hidden too. Left out, a group with no
   * child groups lists its rows.
   */
  readonly levels?: number;
}

/** The lines of `groups`, depth first, with each group open when `isExpanded` says so. */
export function groupDisplayLines<TRow>(
  groups: readonly GroupNode<TRow>[],
  isExpanded: (id: string) => boolean,
  options: GroupDisplayOptions = {},
): GroupDisplayLine<TRow>[] {
  const subtotals = options.subtotals ?? false;
  return groups.flatMap((node): GroupDisplayLine<TRow>[] => {
    const expanded = isExpanded(node.id);
    const header: GroupDisplayLine<TRow> = { kind: "group", node, expanded };
    if (!expanded) {
      return [header];
    }
    const leaf = options.levels === undefined ? node.children.length === 0 : node.depth === options.levels - 1;
    const body: GroupDisplayLine<TRow>[] = leaf
      ? node.members.map(({ row, rowIndex }): GroupDisplayLine<TRow> => ({
          kind: "row",
          row,
          rowIndex,
          depth: node.depth + 1,
          groupId: node.id,
        }))
      : groupDisplayLines(node.children, isExpanded, options);
    return subtotals ? [header, ...body, { kind: "subtotal", node }] : [header, ...body];
  });
}

/** The lines of `groups`, depth first, with the groups whose ids are in `collapsed` closed. */
export function flattenGroupTree<TRow>(
  groups: readonly GroupNode<TRow>[],
  collapsed: ReadonlySet<string>,
): GroupDisplayLine<TRow>[] {
  return groupDisplayLines(groups, (id) => !collapsed.has(id));
}
