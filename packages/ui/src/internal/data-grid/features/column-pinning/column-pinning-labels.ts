// The column-pinning feature's copy, in English by default; a grid passes its own through `columnPinning({ labels })`.

/** The copy of the column-pinning feature. */
export interface ColumnPinningLabels {
  readonly pinStart: string;
  readonly pinEnd: string;
  readonly unpin: string;
  /** The announcement after a column was pinned to a side. */
  readonly pinned: (column: string, side: "start" | "end") => string;
  /** The announcement after a column was unpinned. */
  readonly unpinned: (column: string) => string;
}

/** The English copy. */
export const DEFAULT_COLUMN_PINNING_LABELS: ColumnPinningLabels = {
  pinStart: "Pin to start",
  pinEnd: "Pin to end",
  unpin: "Unpin",
  pinned: (column: string, side: "start" | "end"): string => `${column} pinned to the ${side}`,
  unpinned: (column: string): string => `${column} unpinned`,
};
