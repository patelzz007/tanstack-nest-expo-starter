// The axes a cell selection is measured against: every row id and every column id in display order (the whole data
// set, not only the rows a virtualiser renders), and how many columns are pinned at each side. A selection works on
// these ids and indices, never on the DOM, so it reaches rows that are not on screen.

import { z } from "zod";

/** Two rows, or two columns, share an id. The owner's rule (answer 7): this corrupts selection and editing, so it throws. */
export class GridDuplicateIdError extends Error {
  public readonly axis: "row" | "column";
  public readonly id: string;

  /** Names the axis and the id that appears twice. */
  public constructor(axis: "row" | "column", id: string) {
    super(`[data-grid] The ${axis} id "${id}" appears more than once. Every ${axis} needs its own id.`);
    this.name = "GridDuplicateIdError";
    this.axis = axis;
    this.id = id;
  }
}

/** What a consumer passes: the ids in display order, and the pinned column counts (pinned columns come first and last). */
export interface GridSelectionLayoutInput {
  readonly rowIds: readonly string[];
  readonly columnIds: readonly string[];
  readonly pinnedStartColumnCount?: number | undefined;
  readonly pinnedEndColumnCount?: number | undefined;
}

/** The axes, with an index per id. Built once per change of rows or columns by `createGridSelectionLayout`. */
export interface GridSelectionLayout {
  readonly rowIds: readonly string[];
  readonly columnIds: readonly string[];
  readonly rowIndexById: ReadonlyMap<string, number>;
  readonly columnIndexById: ReadonlyMap<string, number>;
  readonly pinnedStartColumnCount: number;
  readonly pinnedEndColumnCount: number;
}

/** Where a column sits: pinned at the start, scrolling in the middle, or pinned at the end. */
export type GridColumnRegion = "start" | "center" | "end";

const PinnedCountSchema = z.number().int().nonnegative().catch(0);

/** An index per id, throwing `GridDuplicateIdError` when an id repeats. */
function indexIds(axis: "row" | "column", ids: readonly string[]): ReadonlyMap<string, number> {
  const index = new Map<string, number>();
  ids.forEach((id, position): void => {
    if (index.has(id)) {
      throw new GridDuplicateIdError(axis, id);
    }
    index.set(id, position);
  });
  return index;
}

/**
 * The layout of a grid's axes. Duplicate ids throw. A pinned count that is negative, fractional or not a number is read
 * as 0, and the two counts together never exceed the column count (the start side keeps its share first).
 */
export function createGridSelectionLayout(input: GridSelectionLayoutInput): GridSelectionLayout {
  const columnCount = input.columnIds.length;
  const pinnedStart = Math.min(PinnedCountSchema.parse(input.pinnedStartColumnCount ?? 0), columnCount);
  const pinnedEnd = Math.min(PinnedCountSchema.parse(input.pinnedEndColumnCount ?? 0), columnCount - pinnedStart);
  return {
    rowIds: input.rowIds,
    columnIds: input.columnIds,
    rowIndexById: indexIds("row", input.rowIds),
    columnIndexById: indexIds("column", input.columnIds),
    pinnedStartColumnCount: pinnedStart,
    pinnedEndColumnCount: pinnedEnd,
  };
}

/** Whether a column index is pinned at the start, pinned at the end, or scrolls. */
export function gridColumnRegion(layout: GridSelectionLayout, columnIndex: number): GridColumnRegion {
  if (columnIndex < layout.pinnedStartColumnCount) {
    return "start";
  }
  return columnIndex >= layout.columnIds.length - layout.pinnedEndColumnCount ? "end" : "center";
}
