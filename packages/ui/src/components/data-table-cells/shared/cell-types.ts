// ============================================
// data-table-cells/shared/cell-types.ts — what every cell renderer takes
// ============================================
// A renderer is presentation only: it gets the row, the cell's value and a typed configuration, and draws them. It
// computes no business value and fetches nothing. A value the renderer needs beyond the cell's own scalar (a series, an
// image, an address) comes from the row through an accessor in the configuration, so the renderer stays generic over
// the row type.

import type { CellScalar } from "@repo/ui-kit-logic";

/** The three row densities (Phase 0 answer 10: `comfortable` is now `default`). */
export type DataTableCellDensity = "compact" | "default" | "spacious";

/** The densities, in order. */
export const DATA_TABLE_CELL_DENSITIES: readonly DataTableCellDensity[] = ["compact", "default", "spacious"];

/** The props of every cell renderer. */
export interface DataTableCellProps<TRow, TConfig> {
  /** The record the cell belongs to. Never changed. */
  readonly row: TRow;
  /** The cell's own value, as the column read it. */
  readonly value: CellScalar;
  /** The renderer's typed configuration. */
  readonly config: TConfig;
  /** The row density; default from the nearest `DataTableCellFormatProvider`, else `default`. */
  readonly density?: DataTableCellDensity | undefined;
  readonly className?: string | undefined;
}
