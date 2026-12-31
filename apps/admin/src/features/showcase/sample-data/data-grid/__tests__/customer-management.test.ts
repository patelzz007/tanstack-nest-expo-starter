import { describe, expect, it } from "vite-plus/test";

import { customerManagementDataset } from "../scenarios/customer-management";
import { SAMPLE_AS_OF_MS } from "../toolkit/sample-time";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("extra scenario E1, Customer management", () => {
  it("passes every dataset check", () => {
    checkDataset(customerManagementDataset);
  });

  it("uses example.com addresses, every segment, and last orders before the as-of moment", () => {
    const rows = customerManagementDataset.rows().toArray();
    for (const row of rows) {
      expect(row.email.endsWith("@example.com")).toBe(true);
      expect(row.lastOrderAt).toBeLessThan(SAMPLE_AS_OF_MS);
    }
    expect(new Set(rows.map((row): string => row.segment)).size).toBe(4);
    expect(new Set(rows.map((row): string => row.email)).size).toBe(rows.length);
    expect(fingerprintOf(customerManagementDataset)).toMatchInlineSnapshot(`"1cad7209"`);
  });
});
