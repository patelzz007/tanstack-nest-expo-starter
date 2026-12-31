import { describe, expect, it } from "vite-plus/test";

import { strategyScorecardDataset, type StrategyScorecardRow } from "../scenarios/strategy-scorecard";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 14, Strategy Scorecard", () => {
  it("passes every dataset check", () => {
    checkDataset(strategyScorecardDataset);
  });

  it("is a tree of 4 perspectives, 9 objectives and 30 KPIs, weights adding up to 100 % under every parent", () => {
    const rows = strategyScorecardDataset.rows().toArray();
    const byId = new Map(rows.map((row): [string, StrategyScorecardRow] => [row.id, row]));
    expect(rows.filter((row): boolean => row.kind === "perspective")).toHaveLength(4);
    expect(rows.filter((row): boolean => row.kind === "objective")).toHaveLength(9);
    expect(rows.filter((row): boolean => row.kind === "kpi")).toHaveLength(30);
    const parents = new Set(rows.map((row): string | null => row.parentId));
    for (const parentId of parents) {
      const children = rows.filter((row): boolean => row.parentId === parentId);
      expect(
        children.reduce((sum, row): number => sum + row.weight, 0),
        `weights under ${String(parentId)}`,
      ).toBe(100);
      if (parentId !== null) {
        const parent = byId.get(parentId);
        expect(parent?.depth).toBe((children.at(0)?.depth ?? 0) - 1);
        // The weighted roll-up.
        expect(parent?.score).toBeCloseTo(
          Math.round(children.reduce((sum, row): number => sum + row.weight * row.score, 0) / 10) / 10,
          6,
        );
        expect(parent?.offTrackKpis).toBe(children.reduce((sum, row): number => sum + row.offTrackKpis, 0));
      }
    }
    for (const row of rows) {
      if (row.parentId !== null) {
        expect(byId.has(row.parentId), `${row.id}'s parent`).toBe(true);
      }
      expect(row.scoring === null).toBe(row.kind !== "kpi");
    }
    expect(fingerprintOf(strategyScorecardDataset)).toMatchInlineSnapshot(`"e076b825"`);
  });
});
