import {
  MAX_DOT_MATRIX_ROWS,
  dotMatrixGrading,
  dotMatrixLayout,
  dotMatrixLevelOf,
} from "@repo/ui/components/data-table-cells/sparkline/sparkline-dot-matrix-geometry";
import * as fc from "fast-check";

const BOX = { width: 80, height: 18 };

describe("dotMatrixLayout", () => {
  it("lays a short series in one row of dots as large as the height allows", () => {
    expect(dotMatrixLayout([1, 2, 3], undefined, BOX)).toEqual({ shown: [1, 2, 3], rows: 1, columns: 3, pitch: 18 });
  });

  it("shrinks the dots to fit the width, fills rows column by column, and uses one row per point at most", () => {
    const twelve = Array.from({ length: 12 }, (_, index) => index);
    expect(dotMatrixLayout(twelve, 1, BOX)).toMatchObject({ rows: 1, columns: 12, pitch: 6 });
    expect(dotMatrixLayout(twelve, 2, BOX)).toMatchObject({ rows: 2, columns: 6, pitch: 9 });
    expect(dotMatrixLayout([1, 2], 4, BOX)).toMatchObject({ rows: 2, columns: 1, pitch: 9 });
  });

  it("keeps only the latest points that fit at the smallest dot", () => {
    const long = Array.from({ length: 200 }, (_, index) => index);
    const layout = dotMatrixLayout(long, 1, BOX);
    expect(layout?.shown).toHaveLength(26);
    expect(layout?.shown.at(0)).toBe(174);
    expect(layout?.pitch).toBe(3);
  });

  it("refuses rows it cannot draw", () => {
    expect(dotMatrixLayout([1], 0, BOX)).toBeNull();
    expect(dotMatrixLayout([1], MAX_DOT_MATRIX_ROWS + 1, BOX)).toBeNull();
    expect(dotMatrixLayout([1], 1.5, BOX)).toBeNull();
  });

  it("always fits the dots in the box, for any series and rows", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer(), { maxLength: 200 }),
        fc.integer({ min: 1, max: MAX_DOT_MATRIX_ROWS }),
        (series, rows) => {
          const layout = dotMatrixLayout(series, rows, BOX);
          expect(layout).not.toBeNull();
          expect((layout?.columns ?? 0) * (layout?.pitch ?? 0)).toBeLessThanOrEqual(BOX.width);
          expect((layout?.rows ?? 0) * (layout?.columns ?? 0)).toBeGreaterThanOrEqual(layout?.shown.length ?? 0);
        },
      ),
    );
  });
});

describe("dotMatrixGrading and dotMatrixLevelOf", () => {
  it("splits the series' own range evenly by default", () => {
    const grading = dotMatrixGrading([0, 50, 100], {});
    expect(grading).toEqual({ kind: "cuts", cuts: [20, 40, 60, 80] });
    expect([0, 50, 100].map((value) => (grading === null ? null : dotMatrixLevelOf(value, grading)))).toEqual([
      "veryLow",
      "medium",
      "veryHigh",
    ]);
  });

  it("takes a shared axis or cut points, and puts a flat series with neither at the middle level", () => {
    expect(dotMatrixGrading([5], { min: 0, max: 10 })).toEqual({ kind: "cuts", cuts: [2, 4, 6, 8] });
    expect(dotMatrixGrading([5], { thresholds: [-2, -1, 1, 2] })).toEqual({ kind: "cuts", cuts: [-2, -1, 1, 2] });
    const flat = dotMatrixGrading([5, 5], {});
    expect(flat).toEqual({ kind: "flat" });
    expect(flat === null ? null : dotMatrixLevelOf(5, flat)).toBe("medium");
  });

  it("refuses cut points or an axis it cannot read", () => {
    expect(dotMatrixGrading([5], { thresholds: [1, 2] })).toBeNull();
    expect(dotMatrixGrading([5], { min: 10, max: 0 })).toBeNull();
    expect(dotMatrixGrading([5, 5], { min: 5 })).toBeNull();
  });
});
