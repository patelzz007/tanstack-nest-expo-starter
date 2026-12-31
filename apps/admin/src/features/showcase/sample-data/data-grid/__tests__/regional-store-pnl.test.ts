import { describe, expect, it } from "vite-plus/test";

import { regionalStorePnlDataset, type RegionalStoreRow } from "../scenarios/regional-store-pnl";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 2, Regional Store P&L", () => {
  it("passes every dataset check", () => {
    checkDataset(regionalStorePnlDataset);
  });

  it("is a tree of 1 country, 5 regions, 16 states and 48 stores whose parents come first", () => {
    const rows = regionalStorePnlDataset.rows().toArray();
    const byId = new Map(rows.map((row): [string, RegionalStoreRow] => [row.id, row]));
    const seen = new Set<string>();
    for (const row of rows) {
      if (row.parentId !== null) {
        expect(seen.has(row.parentId), `${row.id}'s parent comes before it`).toBe(true);
        expect(row.depth).toBe((byId.get(row.parentId)?.depth ?? -2) + 1);
      }
      seen.add(row.id);
    }
    const levels = rows.map((row): string => row.level);
    expect(levels.filter((level): boolean => level === "country")).toHaveLength(1);
    expect(levels.filter((level): boolean => level === "region")).toHaveLength(5);
    expect(levels.filter((level): boolean => level === "state")).toHaveLength(16);
    expect(levels.filter((level): boolean => level === "store")).toHaveLength(48);
  });

  it("rolls every parent up exactly from its children, and derives the percentages", () => {
    const rows = regionalStorePnlDataset.rows().toArray();
    for (const parent of rows.filter((row): boolean => row.level !== "store")) {
      const children = rows.filter((row): boolean => row.parentId === parent.id);
      for (const field of ["revenue", "plan", "profit", "profitLastYear", "profitChange"] satisfies (keyof RegionalStoreRow)[]) {
        const total = children.reduce((sum, child): bigint => sum + BigInt(child[field]), 0n);
        expect(BigInt(parent[field]), `${parent.id} ${field}`).toBe(total);
      }
    }
    for (const row of rows) {
      expect(row.profitChange).toBe(row.profit - row.profitLastYear);
      expect(row.attainment).toBeCloseTo((row.revenue / row.plan) * 100, 1);
    }
    expect(rows.some((row): boolean => row.profit < 0)).toBe(true);
  });

  it("has a card per region with its revenue and plan", () => {
    const rows = regionalStorePnlDataset.rows().toArray();
    const cards = regionalStorePnlDataset.kpis(rows);
    expect(cards.map((card): string => card.label)).toEqual(["Central", "Northern", "Southern", "East Coast", "East Malaysia"]);
    for (const card of cards) {
      const region = rows.find((row): boolean => row.id === card.id);
      expect(card.value.current).toBe(region?.revenue);
      expect(card.value.target).toBe(region?.plan);
    }
    expect(fingerprintOf(regionalStorePnlDataset)).toMatchInlineSnapshot(`"2795da41"`);
  });
});
