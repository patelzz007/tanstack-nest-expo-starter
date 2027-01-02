import { useHeadHeight } from "@repo/ui/components/data-table/virtual/use-head-height";
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { ResizeObserverStub } from "../../../../../test/resize-observer-stub";

afterEach(() => {
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
});

/** A viewport holding a header. */
function viewportWithHead(): HTMLDivElement {
  const root = document.createElement("div");
  root.append(document.createElement("table"));
  root.querySelector("table")?.append(document.createElement("thead"));
  return root;
}

describe("useHeadHeight", () => {
  it("writes the header's height once where the browser has no ResizeObserver", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    const root = viewportWithHead();
    const { unmount } = renderHook(() => useHeadHeight({ current: root }));
    expect(root.style.getPropertyValue("--data-table-head-height")).toBe("0px");
    expect(() => unmount()).not.toThrow();
  });

  it("follows the header's size while mounted, and stops after", () => {
    const disconnect = vi.fn<() => void>();
    const observe = vi.fn<(target: Element) => void>();
    vi.stubGlobal(
      "ResizeObserver",
      vi.fn(function observer() {
        return { observe, unobserve: (): void => undefined, disconnect };
      }),
    );
    const root = viewportWithHead();
    const { unmount } = renderHook(() => useHeadHeight({ current: root }));
    expect(observe).toHaveBeenCalledWith(root.querySelector("thead"));
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});
