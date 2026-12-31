import { describe, expect, it } from "vite-plus/test";

import { RISK_CATEGORIES, riskBandOf, riskRegisterDataset } from "../scenarios/risk-register";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("extra scenario E9, Risk register", () => {
  it("passes every dataset check", () => {
    checkDataset(riskRegisterDataset);
  });

  it("bands scores at 8 and 15", () => {
    expect(riskBandOf(25)).toBe("high");
    expect(riskBandOf(15)).toBe("high");
    expect(riskBandOf(14)).toBe("medium");
    expect(riskBandOf(8)).toBe("medium");
    expect(riskBandOf(7)).toBe("low");
  });

  it("scores likelihood × impact, with a residual never above the score", () => {
    for (const risk of riskRegisterDataset.rows().toArray()) {
      expect(risk.score).toBe(risk.likelihood * risk.impact);
      expect(risk.band).toBe(riskBandOf(risk.score));
      expect(risk.residualScore).toBeLessThanOrEqual(risk.score);
      expect(RISK_CATEGORIES).toContain(risk.category);
    }
    expect(fingerprintOf(riskRegisterDataset)).toMatchInlineSnapshot(`"7a25317c"`);
  });
});
