// The keyboard navigation feature (spec §5.12, the WAI-ARIA grid pattern). It turns the table into a grid: one cell is
// the tab stop, the arrows, PageUp, PageDown, Home and End move it (with Cmd on macOS or Ctrl elsewhere, Home and End
// go to the grid's corners), Enter or F2 moves into the cell's controls and Escape back to the cell. A cell with a
// single control, such as a sort button or a checkbox, is focused through that control. Moving to a row or column a
// window has not mounted scrolls it in first. The renderer does the focusing; this module says how.

import { gridWarning } from "@repo/ui-kit-logic";

import type { GridFeature } from "../../grid-feature";

/** The keyboard navigation feature's options. */
export interface KeyboardNavigationOptions {
  /** Rows a PageUp or PageDown moves; 10 by default. */
  readonly pageRows?: number;
}

/** What the renderer reads to navigate the grid. */
export interface KeyboardNavigationConfig {
  readonly pageRows: number;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly keyboardNavigation?: KeyboardNavigationConfig;
  }
}

/** The default rows a page key moves. */
const PAGE_ROWS = 10;

/** Makes the table a grid that the keyboard moves through cell by cell. */
export function keyboardNavigation(options: KeyboardNavigationOptions = {}): GridFeature {
  const pageRows = options.pageRows ?? PAGE_ROWS;
  const valid = Number.isInteger(pageRows) && pageRows > 0;
  return {
    id: "keyboardNavigation",
    requires: [],
    tableFeatures: {},
    config: { keyboardNavigation: { pageRows: valid ? pageRows : PAGE_ROWS } },
    setup: ({ warnings }) => {
      if (!valid) {
        warnings.warn(
          gridWarning(
            "invalid-option",
            "keyboardNavigation.pageRows",
            "keyboardNavigation's pageRows must be a positive whole number.",
          ),
        );
      }
      return undefined;
    },
  };
}
