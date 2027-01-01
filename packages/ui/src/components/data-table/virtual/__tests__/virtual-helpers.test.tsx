import {
  keptRange,
  keyAt,
  sizeAt,
  useViewportIsRtl,
  windowHeadersOf,
  windowRowsOf,
} from "@repo/ui/components/data-table/virtual/use-data-table-windows";
import { useHeadHeight } from "@repo/ui/components/data-table/virtual/use-head-height";
import { attributeValue, focusTargetIn } from "@repo/ui/components/data-table/virtual/use-window-focus";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

describe("the window helpers", () => {
  it("key items by id, or by index past the end", () => {
    expect(keyAt([{ id: "a" }], 0)).toBe("a");
    expect(keyAt([{ id: "a" }], 3)).toBe("3");
    expect(sizeAt([], 0)).toBe(0);
  });

  it("drop window items past the rows, and headers of a missing group", () => {
    expect(windowRowsOf([{ index: 5, key: "x", start: 0, end: 1, size: 1, lane: 0 }], [])).toEqual([]);
    expect(windowHeadersOf(undefined, null)).toEqual([]);
  });

  it("read the viewport's direction before the first paint, and again when it changes", () => {
    const page = document.createElement("div");
    page.dir = "rtl";
    const viewport = document.createElement("div");
    page.append(viewport);
    const { result, rerender } = renderHook(() => useViewportIsRtl({ current: viewport }));
    expect(result.current).toBe(true);
    page.dir = "ltr";
    rerender();
    expect(result.current).toBe(false);
    expect(renderHook(() => useViewportIsRtl({ current: null })).result.current).toBe(false);
  });

  it("widen the mounted run to reach a kept row on either side, and leave it alone with none kept", () => {
    const range = { startIndex: 10, endIndex: 12, overscan: 1, count: 100 };
    expect(keptRange(range, [])).toStrictEqual([9, 10, 11, 12, 13]);
    expect(keptRange(range, [6])).toStrictEqual([6, 7, 8, 9, 10, 11, 12, 13]);
    expect(keptRange(range, [15, 11])).toStrictEqual([9, 10, 11, 12, 13, 14, 15]);
  });

  it("measure nothing without a viewport or a header", () => {
    expect(() => renderHook(() => useHeadHeight({ current: null }))).not.toThrow();
    expect(() => renderHook(() => useHeadHeight({ current: document.createElement("div") }))).not.toThrow();
  });

  it("focus a focusable cell itself, else its first control, and escape attribute values", () => {
    const cell = document.createElement("td");
    cell.tabIndex = 0;
    expect(focusTargetIn(cell)).toBe(cell);
    const plain = document.createElement("td");
    plain.innerHTML = "<span>x</span><button>go</button>";
    expect(focusTargetIn(plain)?.textContent).toBe("go");
    expect(attributeValue('a"b\\c')).toBe('a\\"b\\\\c');
  });
});
