import { describe, expect, it } from "vite-plus/test";

import { DEFAULT_FORMULA_LIMITS, resolveFormulaLimits } from "../limits";

describe("formula limits", () => {
  it("has safe defaults", () => {
    expect(DEFAULT_FORMULA_LIMITS).toEqual({
      maxFormulaLength: 8192,
      maxParseDepth: 64,
      maxRangeCells: 100_000,
      maxEvaluationSteps: 1_000_000,
      maxRows: 1_048_576,
      maxColumns: 16_384,
    });
  });

  it("takes the limits a consumer sets and falls back to the default for one that is not a positive whole number", () => {
    const limits = resolveFormulaLimits({ maxParseDepth: 8, maxRangeCells: 0, maxEvaluationSteps: 1.5, maxRows: -1 });
    expect(limits.maxParseDepth).toBe(8);
    expect(limits.maxRangeCells).toBe(100_000);
    expect(limits.maxEvaluationSteps).toBe(1_000_000);
    expect(limits.maxRows).toBe(1_048_576);
  });
});
