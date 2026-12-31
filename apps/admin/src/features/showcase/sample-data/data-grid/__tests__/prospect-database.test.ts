import { describe, expect, it } from "vite-plus/test";

import { HIGH_INTENT_SCORE, PROSPECT_LISTS, PROSPECT_REPS, prospectDatabaseDataset } from "../scenarios/prospect-database";
import { checkDataset, checkedRows, fingerprintOf } from "./dataset-checks";

describe("scenario 23, Prospect Database", () => {
  it("passes every dataset check", () => {
    checkDataset(prospectDatabaseDataset);
  });

  it("reads any row on demand, the same however it is reached", () => {
    const rows = prospectDatabaseDataset.rows();
    expect(rows.length).toBe(50_000);
    for (const index of [0, 1, 24_999, 49_999]) {
      expect(rows.at(index)).toEqual(rows.slice(index, index + 1).at(0));
      expect(rows.at(index)).toEqual(prospectDatabaseDataset.rows().at(index));
    }
    expect(rows.at(49_999)?.id).toBe("PRS-050000");
    expect(prospectDatabaseDataset.rows({ size: 100_000 }).length).toBe(100_000);
    expect(prospectDatabaseDataset.rows({ size: 1_000_000 }).length).toBe(100_000);
  });

  it("owns prospects by a fixed team of reps, on known lists, with intent cards that add up", () => {
    const owners = new Set(PROSPECT_REPS.map((rep): string => rep.fullName));
    const rows = checkedRows(prospectDatabaseDataset);
    for (const row of rows) {
      expect(owners.has(row.owner)).toBe(true);
      expect(new Set(row.lists).size).toBe(row.lists.length);
      for (const list of row.lists) {
        expect(PROSPECT_LISTS).toContain(list);
      }
      expect(row.email.endsWith("@example.com")).toBe(true);
    }
    const kpis = new Map(prospectDatabaseDataset.kpis(rows).map((kpi): [string, number] => [kpi.id, kpi.value.current]));
    expect((kpis.get("high") ?? 0) + (kpis.get("warm") ?? 0) + (kpis.get("cold") ?? 0)).toBe(rows.length);
    expect(kpis.get("high")).toBe(rows.filter((row): boolean => row.intentScore >= HIGH_INTENT_SCORE).length);
    expect(fingerprintOf(prospectDatabaseDataset)).toMatchInlineSnapshot(`"29494989"`);
  });
});
