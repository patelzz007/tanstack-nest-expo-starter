// Why the server refused a change, said in the reader's language (#51). The API sends a reason as a code beside its
// English message (`ApiRefusal`): the rows a change names could not be found because its filter reads a column that
// cannot be filtered by, or the row it names is gone. A grid says the code in its own words, naming the column as its
// header says it, and falls back to the server's message for any reason it has no code for.

import type { ApiRefusal } from "@repo/contracts";

/** The words of each reason the server can give as a code. */
export interface RefusalsLabels {
  /** The rows could not be found: the filter on `column` cannot be read, and what to do about it. */
  readonly unreadableMatch: (column: string) => string;
  /** The row is no longer there. */
  readonly rowGone: string;
}

/** A refused change: the server's message, and its code for the reason when it sent one. */
export interface RefusedChange {
  readonly reason: string;
  readonly because?: ApiRefusal;
}

/** The English copy. */
export const DEFAULT_REFUSALS_LABELS: RefusalsLabels = {
  unreadableMatch: (column: string): string => `the filter on ${column} cannot be read here. Clear that filter and try again.`,
  rowGone: "this row is no longer there. The table now shows the rows as they are.",
};

/**
 * The reason a refused change gives its reader: the server's code said with `labels`, a column named by
 * `columnName` (its header), or else the server's own message.
 */
export function refusalReason(
  refused: RefusedChange,
  labels: RefusalsLabels,
  columnName: (field: string) => string = (field: string): string => field,
): string {
  const { because } = refused;
  if (because === undefined) return refused.reason;
  switch (because.code) {
    case "unreadable-match":
      return labels.unreadableMatch(columnName(because.field));
    case "row-gone":
      return labels.rowGone;
  }
}
