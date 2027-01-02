// Filter simplification (#51, spec §11.4 "filter simplification should preserve logical equivalence"). A filter built
// in a builder, merged from quick filters or read from an old URL can carry structure that means nothing: a group
// inside a group of the same combinator, a group of one, a group with nothing in it, the same test twice. The
// simplified filter matches exactly the rows the original matches (property-tested against the evaluator) and keeps
// the order of what is left, so a person sees their own filter, only tidier.
//
// The rules, each of which preserves meaning:
//
// - A group with nothing in it constrains nothing, so it is removed (an empty filter is `null`).
// - A group of one child is that child.
// - A child group with its parent's combinator is spliced into the parent: `a AND (b AND c)` is `a AND b AND c`. It is
//   left nested when splicing it, with a place kept for each child after it, would give the parent more children than
//   `GRID_FILTER_MAX_CHILDREN`; a child after it is at most one child of the parent, so the bound always holds.
// - A child that repeats an earlier one is removed: `a AND a` is `a`, `a OR a` is `a`. Repeats are recognised by
//   `canonicalGridFilterKey`, so `b AND a` repeats `a AND b`, and `in [1, 2]` repeats `in [2, 1]`.
//
// One pass can free places a splice was waiting for (a repeat after the group goes), so the rules run again until a
// pass changes nothing; each pass that changes something has fewer nodes, so this ends.

import { GRID_FILTER_MAX_CHILDREN, gridConditionOperands, type GridFilterGroup, type GridFilterNode } from "@repo/contracts";

/** Orders two distinct values of a set for a key: numbers numerically and before text, text by code unit. */
function compareSetValues(left: string | number, right: string | number): number {
  const leftIsNumber = Number.isFinite(left);
  if (leftIsNumber !== Number.isFinite(right)) return leftIsNumber ? -1 : 1;
  if (leftIsNumber) return Math.sign(Number(left) - Number(right));
  return String(left) < String(right) ? -1 : 1;
}

/**
 * A text that names what a filter node tests, the same for every node that tests the same thing in the same structure:
 * a group's children in any order, a set's values in any order and repeated. Two nodes with one key are equivalent.
 */
export function canonicalGridFilterKey(node: GridFilterNode): string {
  if (node.kind === "group") {
    const children = node.children.map(canonicalGridFilterKey);
    children.sort();
    return `${node.combinator}(${[...new Set(children)].join(",")})`;
  }
  if (node.operator === "in" || node.operator === "notIn") {
    const values = [...new Set(node.values)];
    values.sort(compareSetValues);
    return JSON.stringify([node.field, node.operator, ...values]);
  }
  return JSON.stringify([node.field, node.operator, ...gridConditionOperands(node)]);
}

/** One node simplified, or `null` when it constrains nothing. */
function simplifyNode(node: GridFilterNode): GridFilterNode | null {
  if (node.kind === "condition") return node;
  const children: GridFilterNode[] = [];
  const keys = new Set<string>();
  /** Adds a child unless an equivalent one is already there. */
  const add = (child: GridFilterNode): void => {
    const key = canonicalGridFilterKey(child);
    if (keys.has(key)) return;
    keys.add(key);
    children.push(child);
  };
  const simplified = node.children
    .map(simplifyNode)
    .filter((child: GridFilterNode | null): child is GridFilterNode => child !== null);
  for (const [index, simple] of simplified.entries()) {
    const later = simplified.length - index - 1;
    const splices = simple.kind === "group" && simple.combinator === node.combinator;
    if (splices && children.length + simple.children.length + later <= GRID_FILTER_MAX_CHILDREN) {
      simple.children.forEach(add);
    } else {
      add(simple);
    }
  }
  if (children.length === 0) return null;
  const only = children.at(0);
  if (children.length === 1 && only !== undefined) return only;
  return { kind: "group", combinator: node.combinator, children };
}

/**
 * The filter with the structure that means nothing taken out (see the rules above). The root stays a group; a filter
 * left with nothing is `null`.
 */
export function simplifyGridFilter(filter: GridFilterGroup | null): GridFilterGroup | null {
  if (filter === null) return null;
  const node = simplifyNode(filter);
  if (node === null) return null;
  const simple: GridFilterGroup = node.kind === "group" ? node : { kind: "group", combinator: "and", children: [node] };
  return JSON.stringify(simple) === JSON.stringify(filter) ? simple : simplifyGridFilter(simple);
}
