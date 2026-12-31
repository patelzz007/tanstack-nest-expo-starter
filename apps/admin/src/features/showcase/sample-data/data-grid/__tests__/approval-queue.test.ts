import { describe, expect, it } from "vite-plus/test";

import { approvalQueueDataset } from "../scenarios/approval-queue";
import { DAY_MS, SAMPLE_AS_OF_MS } from "../toolkit/sample-time";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("extra scenario E8, Approval queue", () => {
  it("passes every dataset check", () => {
    checkDataset(approvalQueueDataset);
  });

  it("asks for money only on money requests, and ages each request from the as-of moment", () => {
    const rows = approvalQueueDataset.rows().toArray();
    for (const row of rows) {
      expect(row.amount === null).toBe(row.type === "leave" || row.type === "access");
      expect(row.ageDays).toBe(Math.floor((SAMPLE_AS_OF_MS - row.submittedAt) / DAY_MS));
    }
    // A large queue, for selecting every matching row.
    expect(approvalQueueDataset.rows({ size: 5000 }).length).toBe(5000);
    expect(fingerprintOf(approvalQueueDataset)).toMatchInlineSnapshot(`"0cdcc43c"`);
  });
});
