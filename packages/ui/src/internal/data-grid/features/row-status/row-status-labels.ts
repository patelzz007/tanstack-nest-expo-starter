// The row status feature's copy, in English by default; a grid passes its own through `rowStatus({ labels })`.

/** Where a row stands. */
export type GridRowStatus = "draft" | "saving" | "saved" | "error" | "deleted";

/** The copy of the row status feature. */
export interface RowStatusLabels {
  /** The name of the status column, for its header. */
  readonly column: string;
  /** Each status in words: the indicator's text for a screen reader and its tooltip. */
  readonly status: Readonly<Record<GridRowStatus, string>>;
}

/** The English copy. */
export const DEFAULT_ROW_STATUS_LABELS: RowStatusLabels = {
  column: "Status",
  status: { draft: "Draft", saving: "Saving", saved: "Saved", error: "Not saved", deleted: "Deleted" },
};
