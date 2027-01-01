// Faceting (#51, FIL-010, FIL-011; spec §5.2 "server faceting"). A facet lists the distinct values of a field among the
// rows the other filters match, with how many rows hold each: the counts beside a multi-select's options. The facet of
// a field leaves out that field's own conditions, so picking "Active" does not hide "Paused" from the same list. The
// API counts them (`@repo/grid-engine`) and a grid asks through a `GridFacetPort`; here is the filter a facet counts over.

import type { GridFilterGroup, GridFilterNode } from "@repo/contracts";

/** A group without the conditions on `field`, or `null` when nothing is left. Emptied groups go too. */
function groupWithout(group: GridFilterGroup, field: string): GridFilterGroup | null {
  const children = group.children.flatMap((child: GridFilterNode): GridFilterNode[] => {
    if (child.kind === "condition") return child.field === field ? [] : [child];
    const kept = groupWithout(child, field);
    return kept === null ? [] : [kept];
  });
  return children.length === 0 ? null : { kind: "group", combinator: group.combinator, children };
}

/**
 * The filter without any condition on `field`: what the facet of `field` counts over. Groups left empty are removed,
 * which is what an empty group means anyway (it constrains nothing).
 */
export function withoutGridField(filter: GridFilterGroup | null, field: string): GridFilterGroup | null {
  return filter === null ? null : groupWithout(filter, field);
}
