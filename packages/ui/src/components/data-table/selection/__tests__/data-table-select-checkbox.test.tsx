import { shiftHeld } from "@repo/ui/components/data-table/selection/data-table-select-checkbox";
import { useSelectionAnnouncer } from "@repo/ui/components/data-table/selection/data-table-selection-announcer";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

describe("selection checkbox helpers", () => {
  it("reads Shift from a click or a key, and from nothing else", () => {
    expect(shiftHeld(new MouseEvent("click", { shiftKey: true }))).toBe(true);
    expect(shiftHeld(new KeyboardEvent("keydown", { shiftKey: false }))).toBe(false);
    expect(shiftHeld(new Event("change"))).toBe(false);
  });

  it("has an announcer that does nothing outside a selection grid", () => {
    const { result } = renderHook(() => useSelectionAnnouncer());
    expect(result.current.expect()).toBeUndefined();
  });
});
