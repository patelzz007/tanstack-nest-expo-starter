import { describe, expect, it } from "vite-plus/test";

import {
  SERVICE_VISIT_DAYS,
  SERVICE_VISIT_SITE_COUNT,
  SERVICE_VISIT_TODAY,
  serviceVisitPlannerDataset,
} from "../scenarios/service-visit-planner";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 9, Service Visit Planner", () => {
  it("passes every dataset check", () => {
    checkDataset(serviceVisitPlannerDataset);
  });

  it("has 18 sites over 21 days, history before today and the plan from today", () => {
    const rows = serviceVisitPlannerDataset.rows().toArray();
    expect(rows).toHaveLength(SERVICE_VISIT_SITE_COUNT);
    expect(SERVICE_VISIT_DAYS).toHaveLength(21);
    for (const row of rows) {
      expect(Object.keys(row.visits)).toEqual([...SERVICE_VISIT_DAYS]);
      const due = Object.entries(row.visits).filter(([, visit]): boolean => visit !== "none");
      expect(due).toHaveLength(row.visitsDue);
      for (const [day, visit] of due) {
        expect(["completed", "missed"].includes(visit)).toBe(day < SERVICE_VISIT_TODAY);
      }
      const covered = due.filter(([, visit]): boolean => visit === "completed" || visit === "booked").length;
      expect(row.coverage).toBeCloseTo((covered / row.visitsDue) * 100, 1);
    }
    const states = new Set(rows.flatMap((row): string[] => Object.values(row.visits)));
    expect([...states].toSorted()).toEqual(["booked", "completed", "missed", "none", "unbooked"]);
    expect(fingerprintOf(serviceVisitPlannerDataset)).toMatchInlineSnapshot(`"05d8631d"`);
  });
});
