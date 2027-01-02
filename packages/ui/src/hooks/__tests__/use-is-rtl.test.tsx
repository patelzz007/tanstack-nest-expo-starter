import { useIsRtl } from "@repo/ui/hooks/use-is-rtl";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

describe("useIsRtl", () => {
  it("reads the element's direction before the first paint, and again when it changes", () => {
    const page = document.createElement("div");
    page.dir = "rtl";
    const element = document.createElement("div");
    page.append(element);
    const { result, rerender } = renderHook(() => useIsRtl({ current: element }));
    expect(result.current).toBe(true);
    page.dir = "ltr";
    rerender();
    expect(result.current).toBe(false);
    expect(renderHook(() => useIsRtl({ current: null })).result.current).toBe(false);
  });
});
