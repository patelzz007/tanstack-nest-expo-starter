import { describe, expect, it } from "vite-plus/test";

import { FREIGHT_DESTINATIONS, freightCargoServicesDataset } from "../scenarios/freight-cargo-services";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("scenario 12, Freight & Cargo Services", () => {
  it("passes every dataset check", () => {
    checkDataset(freightCargoServicesDataset);
  });

  it("is a square matrix of ten ports, with no lane from a port to itself", () => {
    const rows = freightCargoServicesDataset.rows().toArray();
    expect(rows.map((row): string => row.id)).toEqual([...FREIGHT_DESTINATIONS]);
    for (const row of rows) {
      expect(Object.keys(row.lanes)).toEqual([...FREIGHT_DESTINATIONS]);
      expect(row.lanes[row.id]).toBeNull();
      const lanes = Object.values(row.lanes).filter((lane) => lane !== null);
      expect(lanes).toHaveLength(FREIGHT_DESTINATIONS.length - 1);
      expect(row.totalHeadhaul).toBe(lanes.reduce((sum, lane): number => sum + (lane?.headhaul ?? 0), 0));
      expect(row.totalBackhaul).toBe(lanes.reduce((sum, lane): number => sum + (lane?.backhaul ?? 0), 0));
    }
    expect(fingerprintOf(freightCargoServicesDataset)).toMatchInlineSnapshot(`"a361c094"`);
  });
});
