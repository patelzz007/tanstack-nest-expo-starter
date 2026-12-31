// Expand and collapse: the group tree as the list of lines a grid draws. A collapsed group shows its header line only;
// an expanded one shows its child groups, or its rows at the deepest level. Collapsing hides lines, never data: the
// header still carries the group's row count and subtotals.

import type { GroupNode } from "./group-rows";

/** One line of a grouped grid: a group's header, or one of its rows. */
export type GroupDisplayLine<TRow> =
  | { readonly kind: "group"; readonly node: GroupNode<TRow>; readonly expanded: boolean }
  | { readonly kind: "row"; readonly row: TRow; readonly rowIndex: number; readonly depth: number; readonly groupId: string };

/** The lines of `groups`, depth first, with the groups whose ids are in `collapsed` closed. */
export function flattenGroupTree<TRow>(
  groups: readonly GroupNode<TRow>[],
  collapsed: ReadonlySet<string>,
): GroupDisplayLine<TRow>[] {
  return groups.flatMap((node): GroupDisplayLine<TRow>[] => {
    const expanded = !collapsed.has(node.id);
    const header: GroupDisplayLine<TRow> = { kind: "group", node, expanded };
    if (!expanded) {
      return [header];
    }
    if (node.children.length > 0) {
      return [header, ...flattenGroupTree(node.children, collapsed)];
    }
    return [
      header,
      ...node.members.map(({ row, rowIndex }): GroupDisplayLine<TRow> => ({
        kind: "row",
        row,
        rowIndex,
        depth: node.depth + 1,
        groupId: node.id,
      })),
    ];
  });
}
