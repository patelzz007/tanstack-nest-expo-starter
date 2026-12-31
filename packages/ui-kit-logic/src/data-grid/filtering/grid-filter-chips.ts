// Filter chips (#51, FIL-012): what is filtered, as data a toolbar lists, each with a way to remove it. A chip names
// the field by its column label and each value by its option label where the field has options; numbers, dates and
// instants come as values for the view to format in the viewer's locale and zone (the domain formats nothing). Every
// condition of the filter gets a chip, however deep, with the path that removes it; the search gets one too.

import {
  type GridFieldKind,
  type GridFilterGroup,
  type GridFilterNode,
  type GridFilterOperator,
  gridConditionOperands,
} from "@repo/contracts";

import type { GridFieldCatalog } from "./grid-field";

/** One value of a chip: what the filter holds, and the option's label when the field has one for it. */
export interface GridFilterChipValue {
  readonly value: string | number | boolean;
  readonly label: string | null;
}

/** A chip of one condition. */
export interface GridConditionChip {
  readonly kind: "condition";
  /** Unique among the chips of one filter; a stable React key while the filter does not change shape. */
  readonly key: string;
  /** The indices from the root group to the condition; `removeGridFilterAt` takes it. */
  readonly path: readonly number[];
  readonly field: string;
  /** The column's label, or the field id when the grid has no such column. */
  readonly fieldLabel: string;
  readonly fieldKind: GridFieldKind | null;
  readonly operator: GridFilterOperator;
  /** The operands in order: one for most operators, two for `between`, the set for `in`, none for the empties. */
  readonly values: readonly GridFilterChipValue[];
  /** How the condition joins the others of its group. */
  readonly combinator: "and" | "or";
  /** 0 for a condition of the root group, 1 for one inside a group in it, and so on. */
  readonly depth: number;
}

/** The chip of the global search. */
export interface GridSearchChip {
  readonly kind: "search";
  readonly key: "search";
  readonly search: string;
}

export type GridFilterChip = GridConditionChip | GridSearchChip;

/** The chips of one group's conditions and of the groups inside it, in reading order. */
function groupChips<TRow>(group: GridFilterGroup, path: readonly number[], catalog: GridFieldCatalog<TRow>): GridConditionChip[] {
  return group.children.flatMap((child: GridFilterNode, index: number): GridConditionChip[] => {
    const childPath = [...path, index];
    if (child.kind === "group") return groupChips(child, childPath, catalog);
    const field = catalog.get(child.field);
    const labelOf = (value: string | number | boolean): string | null =>
      field?.options.find((option): boolean => option.value === value)?.label ?? null;
    return [
      {
        kind: "condition",
        key: childPath.join("."),
        path: childPath,
        field: child.field,
        fieldLabel: field?.label ?? child.field,
        fieldKind: field?.kind ?? null,
        operator: child.operator,
        values: gridConditionOperands(child).map((value): GridFilterChipValue => ({ value, label: labelOf(value) })),
        combinator: group.combinator,
        depth: path.length,
      },
    ];
  });
}

/** The chips of a query's filter and search: the search first, then each condition in reading order. */
export function gridFilterChips<TRow>(
  query: { readonly filter: GridFilterGroup | null; readonly search: string },
  catalog: GridFieldCatalog<TRow>,
): GridFilterChip[] {
  const search: GridFilterChip[] = query.search.trim() === "" ? [] : [{ kind: "search", key: "search", search: query.search }];
  return query.filter === null ? search : [...search, ...groupChips(query.filter, [], catalog)];
}

/** A group without the node at `path`, or the group as it is when the path leads nowhere. Groups emptied go too. */
function groupWithout(group: GridFilterGroup, path: readonly number[]): GridFilterGroup | null {
  const [index = -1, ...rest] = path;
  const target = Number.isInteger(index) && index >= 0 ? group.children.at(index) : undefined;
  if (target === undefined || (rest.length > 0 && target.kind === "condition")) return group;
  const replaced = target.kind === "group" && rest.length > 0 ? groupWithout(target, rest) : null;
  const children = group.children.flatMap((child: GridFilterNode, at: number): GridFilterNode[] => {
    if (at !== index) return [child];
    return replaced === null ? [] : [replaced];
  });
  return children.length === 0 ? null : { kind: "group", combinator: group.combinator, children };
}

/**
 * The filter without the node at `path` (a chip's path). A group left empty is removed with it, and a filter left
 * with nothing is `null`. A path that leads nowhere changes nothing.
 */
export function removeGridFilterAt(filter: GridFilterGroup | null, path: readonly number[]): GridFilterGroup | null {
  if (filter === null || path.length === 0) return filter;
  return groupWithout(filter, path);
}
