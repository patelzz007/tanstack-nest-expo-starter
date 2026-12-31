import { describe, expect, it } from "vite-plus/test";

import { RESOURCE_PLANNING_WEEKS, resourcePlanningDataset } from "../scenarios/resource-planning";
import { isWeekend } from "../toolkit/sample-time";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("extra scenario E6, Resource planning", () => {
  it("passes every dataset check", () => {
    checkDataset(resourcePlanningDataset);
  });

  it("has a column per week, and totals and over-allocation worked out from the weeks", () => {
    expect(RESOURCE_PLANNING_WEEKS).toHaveLength(12);
    expect(RESOURCE_PLANNING_WEEKS.at(0)).toBe("2026-10-05");
    expect(RESOURCE_PLANNING_WEEKS.some(isWeekend)).toBe(false);
    for (const person of resourcePlanningDataset.rows().toArray()) {
      const hours = RESOURCE_PLANNING_WEEKS.map((week): number => person.allocation[week] ?? Number.NaN);
      expect(Object.keys(person.allocation)).toEqual(RESOURCE_PLANNING_WEEKS);
      expect(person.allocatedHours).toBe(hours.reduce((sum, value): number => sum + value, 0));
      expect(person.overAllocatedWeeks).toBe(hours.filter((value): boolean => value > person.capacityHours).length);
      expect(person.totalCapacityHours).toBe(person.capacityHours * 12);
    }
    expect(resourcePlanningDataset.rows({ size: 0 }).length).toBe(0);
    expect(fingerprintOf(resourcePlanningDataset)).toMatchInlineSnapshot(`"81b92bb8"`);
  });
});
