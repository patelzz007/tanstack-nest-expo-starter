import {
  gaugeArcPath,
  gaugeGeometry,
  gaugeTick,
  progressFraction,
  progressTrackThickness,
  readProgressRange,
  ringGeometry,
  ringTick,
} from "@repo/ui/components/data-table-cells/progress/progress-geometry";

describe("readProgressRange", () => {
  it("accepts a finite range whose maximum is above its minimum", () => {
    expect(readProgressRange(0, 100)).toEqual({ min: 0, max: 100 });
    expect(readProgressRange(-50, 50)).toEqual({ min: -50, max: 50 });
    expect(readProgressRange(10, 10)).toBeNull();
    expect(readProgressRange(10, 0)).toBeNull();
    expect(readProgressRange(Number.NaN, 10)).toBeNull();
    expect(readProgressRange(0, Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe("progressFraction", () => {
  it("is the share of the range covered, clamped for drawing", () => {
    const range = { min: 0, max: 200 };
    expect(progressFraction(50, range)).toBe(0.25);
    expect(progressFraction(-10, range)).toBe(0);
    expect(progressFraction(300, range)).toBe(1);
    expect(progressFraction(0, { min: -100, max: 100 })).toBe(0.5);
  });
});

describe("progressTrackThickness", () => {
  it("is a third of the chart height, never under 4 px", () => {
    expect(progressTrackThickness(14)).toBe(5);
    expect(progressTrackThickness(18)).toBe(6);
    expect(progressTrackThickness(24)).toBe(8);
    expect(progressTrackThickness(6)).toBe(4);
  });
});

describe("ringGeometry and ringTick", () => {
  it("fits the ring's stroke inside its box", () => {
    const ring = ringGeometry(18);
    expect(ring.center).toBe(9);
    expect(ring.stroke).toBe(3);
    expect(ring.radius).toBe(7.5);
    expect(ring.circumference).toBeCloseTo(2 * Math.PI * 7.5);
    expect(ringGeometry(6).stroke).toBe(2);
  });

  it("places a target tick across the ring at its share of the turn", () => {
    const ring = ringGeometry(18);
    const start = ringTick(ring, 0);
    expect(start.x1).toBeCloseTo(9 + 6);
    expect(start.x2).toBeCloseTo(9 + 9);
    expect(start.y1).toBeCloseTo(9);
    const quarter = ringTick(ring, 0.25);
    expect(quarter.x1).toBeCloseTo(9);
    expect(quarter.y1).toBeCloseTo(9 + 6);
    expect(quarter.y2).toBeCloseTo(9 + 9);
  });
});

describe("gaugeGeometry, gaugeArcPath and gaugeTick", () => {
  it("fits a half ring, flat side down, in a box twice as wide as it is high", () => {
    const gauge = gaugeGeometry(18);
    expect(gauge).toEqual({
      width: 36,
      height: 18,
      centerX: 18,
      centerY: 18,
      stroke: 4,
      radius: 16,
      length: Math.PI * 16,
    });
    expect(gaugeGeometry(4).stroke).toBe(2);
  });

  it("draws the arc from the start on the left, over the top, to the end on the right", () => {
    expect(gaugeArcPath(gaugeGeometry(18))).toBe("M 2 18 A 16 16 0 0 1 34 18");
  });

  it("puts a tick across the stroke at a fraction of the half turn", () => {
    const gauge = gaugeGeometry(18);
    const start = gaugeTick(gauge, 0);
    expect(start.x1).toBeCloseTo(4);
    expect(start.x2).toBeCloseTo(0);
    expect(start.y1).toBeCloseTo(18);
    const top = gaugeTick(gauge, 0.5);
    expect(top.x1).toBeCloseTo(18);
    expect(top.y1).toBeCloseTo(4);
    expect(top.y2).toBeCloseTo(0);
    const end = gaugeTick(gauge, 1);
    expect(end.x1).toBeCloseTo(32);
    expect(end.x2).toBeCloseTo(36);
  });
});
