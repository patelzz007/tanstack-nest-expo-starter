import { density } from "@repo/ui/internal/data-grid/features/density/density";
import { DEFAULT_DENSITY_LABELS } from "@repo/ui/internal/data-grid/features/density/density-labels";
import { describe, expect, it } from "vite-plus/test";

describe("density", () => {
  it("registers no TanStack part and puts a menu at the toolbar's end", () => {
    const feature = density();
    expect(feature.id).toBe("density");
    expect(feature.tableFeatures).toEqual({});
    expect(feature.slots?.toolbarEnd).toBeDefined();
    expect(feature.slots?.toolbarStart).toBeUndefined();
    expect(feature.config?.density?.labels).toEqual(DEFAULT_DENSITY_LABELS);
  });

  it("names the middle density `default` (Phase 0 answer 10), and takes other copy", () => {
    expect(Object.keys(DEFAULT_DENSITY_LABELS.names)).toEqual(["compact", "default", "spacious"]);
    expect(density({ labels: { trigger: "Rows" } }).config?.density?.labels.trigger).toBe("Rows");
  });
});
