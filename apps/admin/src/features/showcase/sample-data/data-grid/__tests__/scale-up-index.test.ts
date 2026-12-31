import { describe, expect, it } from "vite-plus/test";

import { SCALE_UP_CHECKS, scaleUpIndexDataset } from "../scenarios/scale-up-index";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 20, Scale-up Index", () => {
  it("passes every dataset check", () => {
    checkDataset(scaleUpIndexDataset);
  });

  it("ranks 12 different states by score, with medals for the top three and an answer for every check", () => {
    const rows = scaleUpIndexDataset.rows().toArray();
    expect(rows).toHaveLength(12);
    expect(new Set(rows.map((row): string => row.code)).size).toBe(12);
    expect(rows.map((row): number => row.rank)).toEqual(Array.from({ length: 12 }, (_, index): number => index + 1));
    expect(rows.map((row): string => row.medal).slice(0, 4)).toEqual(["gold", "silver", "bronze", "none"]);
    rows.slice(1).forEach((row, index): void => {
      expect(row.score).toBeLessThanOrEqual(rows[index].score);
    });
    for (const row of rows) {
      expect(Object.keys(row.checks)).toEqual(SCALE_UP_CHECKS.map((check): string => check.id));
    }
    expect(fingerprintOf(scaleUpIndexDataset)).toMatchInlineSnapshot(`"ac8589c2"`);
  });
});
