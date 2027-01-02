// The order arithmetic of column ordering, pure so it is tested on its own (spec §11.4). A person reorders a subset of
// the columns (one pinned block, or the visible columns of the unpinned middle); every other column keeps its slot.
// Pinned blocks are ordered by the `columnPinning` slice and the middle by `columnOrder`, so a move never takes a
// column out of its block.

/** Where a column sits: pinned to the start, pinned to the end, or in the unpinned middle. */
export type GridColumnBlock = "start" | "center" | "end";

/**
 * `all` with the members of `subset` put in `subset`'s order, in the slots they held: the other ids do not move.
 * Ids of `subset` that are not in `all` are ignored.
 */
export function withSubsetOrder(all: readonly string[], subset: readonly string[]): readonly string[] {
  const members = new Set(subset.filter((id: string): boolean => all.includes(id)));
  const queue = subset.filter((id: string): boolean => members.has(id));
  let next = 0;
  return all.map((id: string): string => {
    if (!members.has(id)) return id;
    const placed = queue.at(next) ?? id;
    next += 1;
    return placed;
  });
}

/** `ids` with the one at `from` moved to `to` (both clamped into the list). */
export function moveTo(ids: readonly string[], from: number, to: number): readonly string[] {
  const last = ids.length - 1;
  const source = Math.min(Math.max(from, 0), last);
  const target = Math.min(Math.max(to, 0), last);
  const moving = ids.at(source);
  if (moving === undefined || source === target) return ids;
  const rest = ids.filter((_id: string, index: number): boolean => index !== source);
  return [...rest.slice(0, target), moving, ...rest.slice(target)];
}

/** `ids` with `id` moved by `step` places (-1 earlier, 1 later); the same list when it cannot move that way. */
export function moveBy(ids: readonly string[], id: string, step: number): readonly string[] {
  const from = ids.indexOf(id);
  const to = from + step;
  if (from === -1 || to < 0 || to >= ids.length) return ids;
  return moveTo(ids, from, to);
}

/**
 * The pinned block's ids ordered as they were at `initial`, ids that were not there at the end in their current
 * order, so a reset puts back the order without unpinning or pinning anything.
 */
export function inInitialOrder(current: readonly string[], initial: readonly string[]): readonly string[] {
  /** Where an id was at the start; ids that were not there come after all of them. */
  const rank = (id: string): number => {
    const at = initial.indexOf(id);
    return at === -1 ? initial.length : at;
  };
  return current.toSorted((a: string, b: string): number => rank(a) - rank(b));
}
