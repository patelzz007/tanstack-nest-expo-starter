import { virtualization } from "@repo/ui/internal/data-grid";
import { describe, expect, it } from "vite-plus/test";

describe("virtualization", () => {
  it("windows rows by default, in a 480 by 1024 viewport, and registers nothing", () => {
    const feature = virtualization();
    expect(feature.config?.virtualization).toEqual({
      rows: { estimateSize: null, overscan: 8 },
      columns: null,
      height: 480,
      width: 1024,
    });
    expect(feature.tableFeatures).toEqual({});
  });

  it("windows columns too when asked, registering column sizing for their widths", () => {
    const feature = virtualization({
      rows: { estimateSize: 30, overscan: 2 },
      columns: { overscan: 1 },
      height: 300,
      width: 800,
    });
    expect(feature.config?.virtualization).toEqual({
      rows: { estimateSize: 30, overscan: 2 },
      columns: { overscan: 1 },
      height: 300,
      width: 800,
    });
    expect(Object.keys(feature.tableFeatures)).toEqual(["columnSizingFeature"]);
    expect(virtualization({ rows: false, columns: true }).config?.virtualization).toMatchObject({
      rows: null,
      columns: { overscan: 2 },
    });
  });
});
