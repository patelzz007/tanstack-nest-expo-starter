// Tree rows on the server (#51, decision D3): the rows of one level of a tree, the top level or one parent's children,
// as a grid query's filter and search leave them. A row stays when it or any row under it matches, so a match keeps
// the rows above it for context; each row says whether it matched itself and how many of its children stay, which is
// what the level under it holds when it is fetched with the same query. The tree is walked without recursion, and a
// row met again on its own path (a cycle in the stored data) counts as not matching there, so no walk runs away.
import type { GridTreeNode } from "@repo/contracts";

import type { GridCatalog, GridFieldSpec, GridScalar } from "./grid-catalog.js";

/** The rows of one level, and each row's node. */
export interface GridTreeLevel<TRow> {
  readonly rows: readonly TRow[];
  readonly nodeOf: (row: TRow) => GridTreeNode;
}

/** A value as the id it names, or `null` for an empty one. */
function idText(value: GridScalar): string | null {
  return value === null ? null : String(value);
}

/** The rows under each parent id, the top level under `null`, in stored order. */
function childrenByParent<TRow>(rows: readonly TRow[], parent: GridFieldSpec<TRow>): ReadonlyMap<string | null, readonly TRow[]> {
  const children = new Map<string | null, TRow[]>();
  for (const row of rows) {
    const key = idText(parent.read(row));
    const siblings = children.get(key);
    if (siblings === undefined) children.set(key, [row]);
    else siblings.push(row);
  }
  return children;
}

/** One step of the walk: a row, and whether its children were already put on the stack. */
interface TreeStep<TRow> {
  readonly row: TRow;
  readonly id: string;
  opened: boolean;
}

/**
 * Whether each row, or a row under it, passes `test`, worked out once per row. `kept(row)` walks the row's subtree
 * the first time it is asked, after the children of every row in it.
 */
function keptRows<TRow>(
  children: ReadonlyMap<string | null, readonly TRow[]>,
  idOf: (row: TRow) => string,
  test: (row: TRow) => boolean,
): (row: TRow) => boolean {
  const kept = new Map<string, boolean>();
  const onPath = new Set<string>();
  const known = (row: TRow): boolean => kept.get(idOf(row)) === true;

  return (start: TRow): boolean => {
    const stack: TreeStep<TRow>[] = [{ row: start, id: idOf(start), opened: false }];
    for (let step = stack.at(-1); step !== undefined; step = stack.at(-1)) {
      const { row, id } = step;
      const below = children.get(id) ?? [];
      if (kept.has(id)) {
        stack.pop();
      } else if (step.opened) {
        stack.pop();
        onPath.delete(id);
        kept.set(id, test(row) || below.some(known));
      } else {
        step.opened = true;
        onPath.add(id);
        for (const child of below) {
          const childId = idOf(child);
          if (!kept.has(childId) && !onPath.has(childId)) stack.push({ row: child, id: childId, opened: false });
        }
      }
    }
    return known(start);
  };
}

/**
 * The rows of the level under `parentId` (the top level for `null`) that stay under `test`, or every one when `test`
 * is `null` (no filter and no search), in stored order, with each one's node. The catalog must have a parent field.
 */
export function treeLevel<TRow>(
  rows: readonly TRow[],
  catalog: GridCatalog<TRow>,
  test: ((row: TRow) => boolean) | null,
  parentId: string | null,
): GridTreeLevel<TRow> {
  const { parentField, idField } = catalog;
  if (parentField === undefined) throw new Error("The grid catalog has no parent field");
  const children = childrenByParent(rows, parentField);
  const idOf = (row: TRow): string => String(idField.read(row));
  const childrenOf = (row: TRow): readonly TRow[] => children.get(idOf(row)) ?? [];
  const level = children.get(parentId) ?? [];

  if (test === null) {
    return { rows: level, nodeOf: (row: TRow): GridTreeNode => ({ childCount: childrenOf(row).length, matched: true }) };
  }
  const kept = keptRows(children, idOf, test);
  return {
    rows: level.filter(kept),
    nodeOf: (row: TRow): GridTreeNode => ({ childCount: childrenOf(row).filter(kept).length, matched: test(row) }),
  };
}
