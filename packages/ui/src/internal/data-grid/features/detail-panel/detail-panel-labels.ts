// The detail panel's copy, in English by default; a grid passes its own through `detailPanel({ labels })`.

/** The copy of the detail panel. */
export interface DetailPanelLabels {
  /** The name of the column of toggles, for its header. */
  readonly column: string;
  /** The name of a row's toggle; whether it is open is its `aria-expanded`. */
  readonly toggle: (row: string) => string;
  /** The name of a row's panel. */
  readonly region: (row: string) => string;
  /** The name of the panel's close button. */
  readonly close: (row: string) => string;
}

/** The English copy. */
export const DEFAULT_DETAIL_PANEL_LABELS: DetailPanelLabels = {
  column: "Details",
  toggle: (row: string): string => `Show details for ${row}`,
  region: (row: string): string => `Details for ${row}`,
  close: (row: string): string => `Close details for ${row}`,
};
