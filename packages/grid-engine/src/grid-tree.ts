// Tree rows on the server (#51, decision D3): the rows of one level of a tree, the top level or one parent's children,
// as a grid query's filter and search leave them. A row stays when it or any row under it matches, so a match keeps
// the rows above it for context; each row says whether it matched itself and how many of its children stay, which is
// what the level under it holds when it is fetched with the same query. The tree is walked without recursion, and a
// row met again on its own path (a cycle in the stored data) counts as not matching there, so no walk runs away.
// Under `treeMatch: "subtree"` a row under a row that matches stays too, so a matching parent shows all its children;
// the walk up is bounded the same way.
import type { GridTreeMatch, GridTreeNode } from "@repo/contracts";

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
 * Whether each row, or a row above it, passes `test`, worked out once per row: the walk goes up the parents until it
 * meets a row already known, the top, or a row it met on this walk (a cycle, which matches nowhere new).
 */
function underMatch<TRow>(
  rows: readonly TRow[],
  idOf: (row: TRow) => string,
  parentOf: (row: TRow) => string | null,
  test: (row: TRow) => boolean,
): (row: TRow) => boolean {
  const byId = new Map(rows.map((row: TRow): readonly [string, TRow] => [idOf(row), row]));
  const known = new Map<string, boolean>();
  return (start: TRow): boolean => {
    const walked: string[] = [];
    let answer = false;
    for (let row: TRow | undefined = start; row !== undefined;) {
      const id = idOf(row);
      const held = known.get(id);
      if (held !== undefined) {
        answer = held;
        break;
      }
      if (walked.includes(id)) break;
      walked.push(id);
      if (test(row)) {
        answer = true;
        break;
      }
      const parent = parentOf(row);
      row = parent === null ? undefined : byId.get(parent);
    }
    for (const id of walked) known.set(id, answer);
    return answer;
  };
}

/**
 * The test a tree's rows are kept by under `mode`: a row that passes `test`, a row above one that does (for context),
 * and under `subtree` a row below one that does. `matched` says which rows matched, themselves or, under `subtree`,
 * through a row above them.
 */
function treeTests<TRow>(
  rows: readonly TRow[],
  catalog: GridCatalog<TRow>,
  parentField: GridFieldSpec<TRow>,
  test: (row: TRow) => boolean,
  mode: GridTreeMatch,
): { readonly kept: (row: TRow) => boolean; readonly matched: (row: TRow) => boolean } {
  const children = childrenByParent(rows, parentField);
  const idOf = (row: TRow): string => String(catalog.idField.read(row));
  const matched = mode === "subtree" ? underMatch(rows, idOf, (row: TRow) => idText(parentField.read(row)), test) : test;
  const above = keptRows(children, idOf, test);
  return { kept: (row: TRow): boolean => matched(row) || above(row), matched };
}

/**
 * The rows of the level under `parentId` (the top level for `null`) that stay under `test` as `mode` keeps them (the
 * rows that match and those above them, by default), or every one when `test` is `null` (no filter and no search),
 * in stored order, with each one's node. The catalog must have a parent field.
 */
export function treeLevel<TRow>(
  rows: readonly TRow[],
  catalog: GridCatalog<TRow>,
  test: ((row: TRow) => boolean) | null,
  parentId: string | null,
  mode: GridTreeMatch = "path",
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
  const { kept, matched } = treeTests(rows, catalog, parentField, test, mode);
  return {
    rows: level.filter(kept),
    nodeOf: (row: TRow): GridTreeNode => ({ childCount: childrenOf(row).filter(kept).length, matched: matched(row) }),
  };
}

/**
 * The test of the rows a match keeps: those that pass `test`, or, over tree rows with a `treeMatch`, those any level
 * of the tree shows under it (the rows that match, the rows above them, and under `subtree` the rows below them).
 */
export function matchTest<TRow>(
  rows: readonly TRow[],
  catalog: GridCatalog<TRow>,
  test: (row: TRow) => boolean,
  treeMatch: GridTreeMatch | undefined,
): (row: TRow) => boolean {
  const { parentField } = catalog;
  if (parentField === undefined || treeMatch === undefined) return test;
  return treeTests(rows, catalog, parentField, test, treeMatch).kept;
}
