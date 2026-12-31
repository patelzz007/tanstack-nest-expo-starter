// ============================================
// data-table-cells/shared/cell-number.ts — reading a cell's number and its per-row options
// ============================================
// Pure functions, no React, shared by the chart renderers (progress, bar, heatmap).

import type { CellScalar } from "@repo/ui-kit-logic";
import { z } from "zod";

/** A cell value read as a number to draw, or why it cannot be drawn. */
export type CellNumber =
  | { readonly kind: "number"; readonly value: number }
  | { readonly kind: "empty" }
  | { readonly kind: "invalid" };

/** A number or a bigint, as a number. Zod's number already refuses `NaN` and the infinities. */
const CellNumberSchema = z.union([z.number(), z.bigint().transform((value): number => Number(value))]);

const EMPTY_CELL_NUMBER: CellNumber = { kind: "empty" };
const INVALID_CELL_NUMBER: CellNumber = { kind: "invalid" };

/** Reads a cell's value: `null`/`undefined` are empty; a finite number or bigint is drawn; anything else is invalid. */
export function readCellNumber(value: CellScalar): CellNumber {
  if (value === null || value === undefined) {
    return EMPTY_CELL_NUMBER;
  }
  const parsed = CellNumberSchema.safeParse(value);
  // A bigint too large for a number becomes an infinity, which cannot be drawn.
  return parsed.success && Number.isFinite(parsed.data) ? { kind: "number", value: parsed.data } : INVALID_CELL_NUMBER;
}

/** `value` when it is a finite number, else `null`: for optional numbers in a configuration, such as a target. */
export function readFiniteNumber(value: number | null | undefined): number | null {
  return value !== null && value !== undefined && Number.isFinite(value) ? value : null;
}

/**
 * A configuration option that may be fixed or per row: the accessor wins when it is given, even when it answers
 * `null` (that row has none); otherwise the fixed value.
 */
export function perRowOption<TRow, TValue>(
  row: TRow,
  fixed: TValue | undefined,
  forRow: ((row: TRow) => TValue | null | undefined) | undefined,
): TValue | null | undefined {
  return forRow === undefined ? fixed : forRow(row);
}
