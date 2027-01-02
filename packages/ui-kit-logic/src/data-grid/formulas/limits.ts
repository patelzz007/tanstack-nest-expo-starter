// The formula engine's bounds (spec §10): how long and how deeply nested a formula may be, how many cells one range
// may cover, how much work one formula may do, and how far the grid reaches. Every one is configurable; the defaults
// are safe for a browser tab. Going past one gives an error value, never an exception or a hung page.

import { z } from "zod";

/** A whole number of at least one, or `fallback` for anything else (left out, zero, negative, fractional). */
function limit(fallback: number): z.ZodCatch<z.ZodNumber> {
  return z.number().int().positive().catch(fallback);
}

/** The bounds, each with its safe default. */
export const FormulaLimitsSchema = z.object({
  /** Characters in one formula, `=` included. Excel's limit. */
  maxFormulaLength: limit(8192),
  /** Nesting of brackets, function calls and unary signs. Excel allows 64 nested function calls. */
  maxParseDepth: limit(64),
  /** Cells one range may cover, so `=SUM(A1:XFD1048576)` cannot allocate a billion cells. */
  maxRangeCells: limit(100_000),
  /** Steps one formula's evaluation may take: one per expression node and one per range cell read. */
  maxEvaluationSteps: limit(1_000_000),
  /** Rows the grid reaches, for A1 references and fill. Excel's sheet size. */
  maxRows: limit(1_048_576),
  /** Columns the grid reaches (XFD), for A1 references and fill. */
  maxColumns: limit(16_384),
});

/** The bounds in force. */
export type FormulaLimits = z.output<typeof FormulaLimitsSchema>;

/** The bounds a consumer may set; any left out keep their default. */
export type FormulaLimitsInput = Partial<FormulaLimits>;

/**
 * The bounds with every default filled in. A limit that is not a positive whole number falls back to its default, so a
 * bad setting can never switch a bound off.
 */
export function resolveFormulaLimits(input: FormulaLimitsInput = {}): FormulaLimits {
  return FormulaLimitsSchema.parse(input);
}

/** The default bounds. */
export const DEFAULT_FORMULA_LIMITS: FormulaLimits = resolveFormulaLimits();
