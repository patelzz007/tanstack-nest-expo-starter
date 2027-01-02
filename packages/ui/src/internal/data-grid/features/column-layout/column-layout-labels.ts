// The layout feature's copy, in English by default; a grid passes its own through `columnLayout({ labels })`.

/** The copy of the layout feature. */
export interface ColumnLayoutLabels {
  /** The toolbar button's text and the menu's name. */
  readonly trigger: string;
  /** The heading over the presets. */
  readonly presets: string;
  readonly reset: string;
  /** The announcement after a preset is applied. */
  readonly applied: (label: string) => string;
  /** The announcement after the layout is reset. */
  readonly resetDone: string;
}

/** The English copy. */
export const DEFAULT_COLUMN_LAYOUT_LABELS: ColumnLayoutLabels = {
  trigger: "Layout",
  presets: "Layouts",
  reset: "Reset layout",
  applied: (label: string): string => `Layout ${label} applied`,
  resetDone: "Layout reset to how the table started",
};
