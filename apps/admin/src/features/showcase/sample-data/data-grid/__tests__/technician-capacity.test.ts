import { describe, expect, it } from "vite-plus/test";

import { TECHNICIAN_CAPACITY_DAYS, TECHNICIAN_WORKDAY_HOURS, technicianCapacityDataset } from "../scenarios/technician-capacity";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 10, Technician Capacity", () => {
  it("passes every dataset check", () => {
    checkDataset(technicianCapacityDataset);
  });

  it("tints every day by its state, which agrees with its hours", () => {
    const rows = technicianCapacityDataset.rows().toArray();
    for (const row of rows) {
      expect(Object.keys(row.hours)).toEqual([...TECHNICIAN_CAPACITY_DAYS]);
      for (const day of TECHNICIAN_CAPACITY_DAYS) {
        const hours = row.hours[day] ?? -1;
        const state = row.dayStates[day];
        expect(state === "overtime").toBe(hours > TECHNICIAN_WORKDAY_HOURS);
        expect(state === "booked" || state === "overtime").toBe(hours > 0);
      }
      expect(row.dayStates["2026-12-25"]).toBe("holiday");
      expect(row.dayStates["2026-12-05"]).toBe("off");
      expect(row.bookedHours).toBe(Object.values(row.hours).reduce((sum, hours): number => sum + hours, 0));
    }
    const states = new Set(rows.flatMap((row): string[] => Object.values(row.dayStates)));
    expect([...states].toSorted()).toEqual(["available", "booked", "holiday", "off", "overtime"]);
    expect(fingerprintOf(technicianCapacityDataset)).toMatchInlineSnapshot(`"4e205225"`);
  });
});
