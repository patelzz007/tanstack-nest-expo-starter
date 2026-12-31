import { mobileCards } from "@repo/ui/internal/data-grid/features/mobile-cards/mobile-cards";
import { describe, expect, it } from "vite-plus/test";

describe("mobileCards", () => {
  it("wraps the table, registers no TanStack part, and switches at md unless told", () => {
    const feature = mobileCards();
    expect(feature.id).toBe("mobileCards");
    expect(feature.tableFeatures).toEqual({});
    expect(feature.slots?.wrapTable).toBeDefined();
    expect(feature.config?.mobileCards).toEqual({ breakpoint: "md" });
    expect(mobileCards({ breakpoint: "sm" }).config?.mobileCards).toEqual({ breakpoint: "sm" });
  });
});
