import { describe, expect, it } from "vite-plus/test";

import { COMPLIANCE_AS_OF_DATE, complianceTrackerDataset } from "../scenarios/compliance-tracker";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("extra scenario E10, Compliance tracker", () => {
  it("passes every dataset check", () => {
    checkDataset(complianceTrackerDataset);
  });

  it("is overdue only past the deadline with evidence missing, and links on example.com", () => {
    expect(COMPLIANCE_AS_OF_DATE).toBe("2027-01-01");
    const rows = complianceTrackerDataset.rows().toArray();
    for (const control of rows) {
      expect(control.overdue).toBe(control.deadline < COMPLIANCE_AS_OF_DATE && control.evidenceCount < control.evidenceRequired);
      expect(control.status === "complete").toBe(control.evidenceCount === control.evidenceRequired);
      expect(control.evidenceUrl).toBe(`https://example.com/evidence/${control.id}`);
    }
    expect(rows.some((control): boolean => control.overdue)).toBe(true);
    expect(fingerprintOf(complianceTrackerDataset)).toMatchInlineSnapshot(`"25401072"`);
  });
});
