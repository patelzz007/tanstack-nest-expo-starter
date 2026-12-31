import { createInitialGridState } from "@repo/ui/internal/data-grid";
import { columnLayout } from "@repo/ui/internal/data-grid/features/column-layout/column-layout";
import { DEFAULT_COLUMN_LAYOUT_LABELS } from "@repo/ui/internal/data-grid/features/column-layout/column-layout-labels";
import { columnLayoutOf, hasLayout } from "@repo/ui/internal/data-grid/features/column-layout/column-layout-state";
import { describe, expect, it } from "vite-plus/test";

describe("columnLayout", () => {
  it("carries its presets and copy, registers no TanStack part, and throws for two presets with one id", () => {
    const presets = [{ id: "narrow", label: "Narrow", layout: { columnVisibility: { notes: false } } }];
    const feature = columnLayout({ presets, labels: { trigger: "View" } });
    expect(feature.tableFeatures).toEqual({});
    expect(feature.config?.columnLayout?.presets).toBe(presets);
    expect(feature.config?.columnLayout?.labels.trigger).toBe("View");
    expect(columnLayout().config?.columnLayout?.presets).toEqual([]);
    expect(() => columnLayout({ presets: [...presets, { id: "narrow", label: "Again", layout: {} }] })).toThrow(
      'Two layout presets have the id "narrow"',
    );
    expect(DEFAULT_COLUMN_LAYOUT_LABELS.applied("Narrow")).toBe("Layout Narrow applied");
  });

  it("matches a layout by the slices it names, whatever the key order", () => {
    const state = createInitialGridState({
      columnVisibility: { a: false, b: true },
      columnSizing: { a: 120, b: 80 },
      columnOrder: ["b", "a"],
      columnPinning: { start: ["a"], end: [] },
    });
    const current = columnLayoutOf(state);
    expect(hasLayout(current, {})).toBe(true);
    expect(hasLayout(current, { columnVisibility: { b: true, a: false } })).toBe(true);
    expect(hasLayout(current, { columnSizing: { b: 80, a: 120 }, columnOrder: ["b", "a"] })).toBe(true);
    expect(hasLayout(current, { columnPinning: { end: [], start: ["a"] } })).toBe(true);
    expect(hasLayout(current, { columnOrder: ["a", "b"] })).toBe(false);
    expect(hasLayout(current, { columnPinning: { start: [], end: ["a"] } })).toBe(false);
    expect(hasLayout(current, { columnSizing: { a: 100 } })).toBe(false);
  });
});
