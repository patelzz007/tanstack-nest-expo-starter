// The column-ordering feature's copy, in English by default; a grid passes its own through `columnOrdering({ labels })`.

import type { GridColumnBlock } from "./column-order";

/** The copy of the column-ordering feature. */
export interface ColumnOrderingLabels {
  /** The toolbar button's text. */
  readonly trigger: string;
  /** The panel's title. */
  readonly title: string;
  /** The panel's short help, below its title. */
  readonly description: string;
  /** Each block's heading. */
  readonly blocks: Readonly<Record<GridColumnBlock, string>>;
  /** Marks a hidden column in the list. */
  readonly hidden: string;
  /** The drag handle's name. */
  readonly drag: (label: string) => string;
  readonly moveUp: (label: string) => string;
  readonly moveDown: (label: string) => string;
  /** Puts the order back as the table started. */
  readonly reset: string;
  /** The header-menu commands, by where the column goes on screen. */
  readonly moveLeft: string;
  readonly moveRight: string;
  /** What a screen reader hears on a drag handle: how to pick up, move, drop and cancel. */
  readonly dragInstructions: string;
  /** The announcement after a column moves. */
  readonly moved: (label: string, position: number, count: number) => string;
  readonly pickedUp: (label: string, position: number, count: number) => string;
  /** The announcement while a dragged column is over a place. */
  readonly over: (label: string, position: number, count: number) => string;
  readonly cancelled: (label: string, position: number, count: number) => string;
  /** The announcement after a drop that changes nothing. */
  readonly unchanged: (label: string) => string;
  /** The announcement after the order is reset. */
  readonly resetDone: string;
}

/** "position 2 of 5". */
function place(position: number, count: number): string {
  return `position ${String(position)} of ${String(count)}`;
}

/** The English copy. */
export const DEFAULT_COLUMN_ORDERING_LABELS: ColumnOrderingLabels = {
  trigger: "Reorder",
  title: "Column order",
  description: "Drag a column by its handle, or move it with its arrows. Pinned columns move within their block.",
  blocks: { start: "Pinned to start", center: "Columns", end: "Pinned to end" },
  hidden: "hidden",
  drag: (label: string): string => `Drag ${label}`,
  moveUp: (label: string): string => `Move ${label} up`,
  moveDown: (label: string): string => `Move ${label} down`,
  reset: "Reset order",
  moveLeft: "Move left",
  moveRight: "Move right",
  dragInstructions:
    "To pick up a column, press Space or Enter. Use the arrow keys to move it, Space or Enter to drop it, or Escape to cancel.",
  moved: (label: string, position: number, count: number): string => `${label} moved to ${place(position, count)}`,
  pickedUp: (label: string, position: number, count: number): string => `Picked up ${label}, ${place(position, count)}`,
  over: (label: string, position: number, count: number): string => `${label} is over ${place(position, count)}`,
  cancelled: (label: string, position: number, count: number): string =>
    `Moving ${label} was cancelled. It is back at ${place(position, count)}`,
  unchanged: (label: string): string => `${label} was dropped where it was`,
  resetDone: "Column order reset",
};
