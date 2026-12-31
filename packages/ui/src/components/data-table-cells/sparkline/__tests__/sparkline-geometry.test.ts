import {
  MAX_SPARKLINE_POINTS,
  sparklineAreaPath,
  sparklineBars,
  sparklineEnd,
  sparklineLinePath,
  sparklinePoints,
  sparklineRangeBand,
  sparklineSeries,
  type SparklineBox,
} from "@repo/ui/components/data-table-cells/sparkline/sparkline-geometry";

const BOX: SparklineBox = { width: 80, height: 18 };

describe("sparklineSeries", () => {
  it("keeps the finite points, in order", () => {
    expect(sparklineSeries([3, Number.NaN, 5, Number.POSITIVE_INFINITY, -1])).toEqual([3, 5, -1]);
    expect(sparklineSeries([])).toEqual([]);
  });

  it(`keeps only the latest ${MAX_SPARKLINE_POINTS} points`, () => {
    const long = Array.from({ length: 250 }, (_, index) => index);
    const kept = sparklineSeries(long);
    expect(kept).toHaveLength(MAX_SPARKLINE_POINTS);
    expect(kept.at(0)).toBe(50);
    expect(kept.at(-1)).toBe(249);
  });
});

describe("sparklineLinePath and sparklineEnd", () => {
  it("spans the box, with the highest point at the top", () => {
    expect(sparklineLinePath([0, 10], BOX)).toBe("M2 16 L78 2");
    expect(sparklineLinePath([10, 0, 5], BOX)).toBe("M2 2 L40 16 L78 9");
    expect(sparklineEnd([10, 0, 5], 5, BOX)).toEqual({ x: 78, y: 9 });
  });

  it("draws a flat series across the middle, without dividing by zero", () => {
    expect(sparklineLinePath([4, 4, 4], BOX)).toBe("M2 9 L40 9 L78 9");
  });

  it("centres a single point and has nothing to draw for no points", () => {
    expect(sparklineLinePath([7], BOX)).toBe("M40 9");
    expect(sparklineEnd([7], 7, BOX)).toEqual({ x: 40, y: 9 });
    expect(sparklineLinePath([], BOX)).toBe("");
  });

  it("rounds coordinates to two decimals", () => {
    expect(sparklineLinePath([0, 1, 3], BOX)).toBe("M2 16 L40 11.33 L78 2");
  });
});

describe("sparklinePoints", () => {
  it("places every point in the box, scaled to the series' own range", () => {
    expect(sparklinePoints([10, 0, 5], BOX)).toEqual([
      { x: 2, y: 2 },
      { x: 40, y: 16 },
      { x: 78, y: 9 },
    ]);
    expect(sparklinePoints([], BOX)).toEqual([]);
  });
});

describe("sparklineAreaPath", () => {
  it("closes the line down to the bottom of the box", () => {
    expect(sparklineAreaPath([0, 10], BOX)).toBe("M2 16 L78 2 L78 18 L2 18 Z");
    expect(sparklineAreaPath([], BOX)).toBe("");
  });
});

describe("sparklineBars", () => {
  it("draws a bar per point from the zero line", () => {
    const bars = sparklineBars([5, 10], BOX);
    expect(bars).toHaveLength(2);
    const [first, second] = bars;
    expect(first).toEqual({ x: 6, y: 9, width: 28, height: 7 });
    expect(second).toEqual({ x: 46, y: 2, width: 28, height: 14 });
  });

  it("hangs negative bars below the zero line", () => {
    const [up, down] = sparklineBars([10, -10], BOX);
    expect(up).toEqual({ x: 6, y: 2, width: 28, height: 7 });
    expect(down).toEqual({ x: 46, y: 9, width: 28, height: 7 });
  });

  it("keeps a hairline for zero and for an all-zero series", () => {
    const [zero] = sparklineBars([0, 0], BOX);
    expect(zero?.height).toBe(1);
    expect(sparklineBars([], BOX)).toEqual([]);
  });

  it("never draws a bar narrower than a pixel", () => {
    const many = sparklineBars(
      Array.from({ length: 200 }, () => 1),
      BOX,
    );
    expect(many.at(0)?.width).toBe(1);
  });
});

describe("sparklineRangeBand", () => {
  it("spans the series' own range by default, with the latest value's place", () => {
    expect(sparklineRangeBand([4, 10, 6], 6, {}, BOX)).toEqual({ low: 4, high: 10, x: 2, width: 76, latestX: 27.33 });
  });

  it("draws on a shared axis, clamping values off it, and keeps a sliver for a series that hardly moves", () => {
    expect(sparklineRangeBand([20, 60], 60, { min: 0, max: 100 }, BOX)).toEqual({
      low: 20,
      high: 60,
      x: 17.2,
      width: 30.4,
      latestX: 47.6,
    });
    expect(sparklineRangeBand([-5, 150], 150, { min: 0, max: 100 }, BOX)).toMatchObject({ x: 2, width: 76, latestX: 78 });
    expect(sparklineRangeBand([50, 50], 50, { min: 0, max: 100 }, BOX)).toMatchObject({ width: 2 });
  });

  it("puts a flat axis in the middle, and refuses an axis it cannot read", () => {
    expect(sparklineRangeBand([5, 5], 5, {}, BOX)).toMatchObject({ x: 40, width: 2, latestX: 40 });
    expect(sparklineRangeBand([5], 5, { min: 10, max: 0 }, BOX)).toBeNull();
    expect(sparklineRangeBand([5], 5, { min: Number.NaN }, BOX)).toBeNull();
    expect(sparklineRangeBand([5], 5, { max: Number.POSITIVE_INFINITY }, BOX)).toBeNull();
  });
});
