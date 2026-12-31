// Stable ids (ADR-0039). Rows and columns are addressed by id, never by position, so a duplicate would send a selection
// or an edit to the wrong row. It is the one misconfiguration the grid throws for (Phase 0 answer 7).

/** Each id that occurs more than once, listed once, in the order it first repeats. */
export function findDuplicateGridIds(ids: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) duplicates.add(id);
    seen.add(id);
  }
  return [...duplicates];
}

/** The duplicates of `ids`, quoted and joined, for a message. */
function quoted(ids: readonly string[]): string {
  return ids.map((id: string): string => `"${id}"`).join(", ");
}

/** Throws when two rows share an id. */
export function assertUniqueGridRowIds(ids: readonly string[]): void {
  const duplicates = findDuplicateGridIds(ids);
  if (duplicates.length > 0) {
    throw new Error(
      `Two rows have the id ${quoted(duplicates)}. getRowId must give every row its own id, or selection and edits reach the wrong row.`,
    );
  }
}

/** Throws when two columns share an id. */
export function assertUniqueGridColumnIds(ids: readonly string[]): void {
  const duplicates = findDuplicateGridIds(ids);
  if (duplicates.length > 0) {
    throw new Error(`Two columns have the id ${quoted(duplicates)}. Give each column its own id (or accessorKey).`);
  }
}
