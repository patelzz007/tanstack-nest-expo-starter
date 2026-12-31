import {
  clampGridColumnSize,
  gridResizedWidths,
  gridResizeKeyAction,
  gridResizeRatioBounds,
  gridResizeSign,
  type GridResizeLeaf,
} from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-math";
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

const leaf = (id: string, size: number, minSize = 20, maxSize = 1000): GridResizeLeaf => ({ id, size, minSize, maxSize });

describe("column sizing maths", () => {
  it("clamps a width to its bounds", () => {
    expect(clampGridColumnSize(10, { minSize: 20, maxSize: 100 })).toBe(20);
    expect(clampGridColumnSize(200, { minSize: 20, maxSize: 100 })).toBe(100);
    expect(clampGridColumnSize(50, { minSize: 20, maxSize: 100 })).toBe(50);
  });

  it("bounds the shared ratio by every leaf, ignoring leaves with no width", () => {
    const bounds = gridResizeRatioBounds([leaf("a", 100, 50, 200), leaf("b", 100, 80, 120)]);
    expect(bounds.min).toBeCloseTo(-0.2);
    expect(bounds.max).toBeCloseTo(0.2);
    expect(gridResizeRatioBounds([leaf("a", 0)])).toEqual({ min: -0.999999, max: Number.POSITIVE_INFINITY });
  });

  it("moves one column's edge by the delta, inside its bounds, with two decimals", () => {
    expect(gridResizedWidths([leaf("a", 100)], 33.333)).toEqual(new Map([["a", 133.33]]));
    expect(gridResizedWidths([leaf("a", 100, 60)], -80)).toEqual(new Map([["a", 60]]));
    expect(gridResizedWidths([leaf("a", 100, 60, 300)], Number.POSITIVE_INFINITY)).toEqual(new Map([["a", 300]]));
    expect(gridResizedWidths([leaf("a", 100, 60, 300)], Number.NEGATIVE_INFINITY)).toEqual(new Map([["a", 60]]));
  });

  it("shares a group's change by its leaves' widths and stops at the first bound", () => {
    expect(gridResizedWidths([leaf("a", 100), leaf("b", 300)], 40)).toEqual(
      new Map([
        ["a", 110],
        ["b", 330],
      ]),
    );
    expect(gridResizedWidths([leaf("a", 100, 20, 120), leaf("b", 300)], 400)).toEqual(
      new Map([
        ["a", 120],
        ["b", 360],
      ]),
    );
    expect(gridResizedWidths([leaf("a", 0, 0)], 50)).toEqual(new Map([["a", 0]]));
  });

  it("keeps every leaf inside its bounds and a group's proportions, whatever the delta", () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ size: fc.integer({ min: 20, max: 900 }), min: fc.integer({ min: 1, max: 20 }) }), {
          minLength: 1,
          maxLength: 5,
        }),
        fc.double({ min: -5000, max: 5000, noNaN: true }),
        (specs, delta) => {
          const leaves = specs.map((spec, index) => leaf(String(index), spec.size, spec.min, 1000));
          const widths = gridResizedWidths(leaves, delta);
          const first = leaves.at(0);
          const ratio = (widths.get("0") ?? 0) / (first?.size ?? 1);
          for (const each of leaves) {
            const width = widths.get(each.id) ?? 0;
            expect(width).toBeGreaterThanOrEqual(each.minSize);
            expect(width).toBeLessThanOrEqual(each.maxSize);
            expect(Math.abs(width / each.size - ratio)).toBeLessThan(0.01);
          }
        },
      ),
    );
  });

  it("turns movement into growth by the direction and the pinned side", () => {
    expect(gridResizeSign("ltr", false)).toBe(1);
    expect(gridResizeSign("rtl", false)).toBe(-1);
    expect(gridResizeSign("ltr", true)).toBe(-1);
    expect(gridResizeSign("rtl", true)).toBe(1);
  });

  it("maps keys to actions", () => {
    const steps = { step: 10, largeStep: 50 };
    expect(gridResizeKeyAction("ArrowRight", false, steps)).toEqual({ kind: "move", pixels: 10 });
    expect(gridResizeKeyAction("ArrowLeft", true, steps)).toEqual({ kind: "move", pixels: -50 });
    expect(gridResizeKeyAction("Home", false, steps)).toEqual({ kind: "min" });
    expect(gridResizeKeyAction("End", false, steps)).toEqual({ kind: "max" });
    expect(gridResizeKeyAction("Enter", false, steps)).toEqual({ kind: "autoSize" });
    expect(gridResizeKeyAction("a", false, steps)).toEqual({ kind: "none" });
  });
});
