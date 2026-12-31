import {
  perRowOption,
  progressFraction,
  progressTrackThickness,
  readCellNumber,
  readFiniteNumber,
  readProgressRange,
  ringGeometry,
  ringTick,
} from "@repo/ui/components/data-table-cells/progress/progress-geometry";

describe("readCellNumber", () => {
  it("reads finite numbers and bigints, and names missing or unreadable values", () => {
    expect(readCellNumber(42.5)).toEqual({ kind: "number", value: 42.5 });
    expect(readCellNumber(7n)).toEqual({ kind: "number", value: 7 });
    expect(readCellNumber(null)).toEqual({ kind: "empty" });
    expect(readCellNumber(undefined)).toEqual({ kind: "empty" });
    expect(readCellNumber("12")).toEqual({ kind: "invalid" });
    expect(readCellNumber(true)).toEqual({ kind: "invalid" });
    expect(readCellNumber(Number.NaN)).toEqual({ kind: "invalid" });
    expect(readCellNumber(Number.POSITIVE_INFINITY)).toEqual({ kind: "invalid" });
    expect(readCellNumber(10n ** 400n)).toEqual({ kind: "invalid" });
  });
});

describe("readFiniteNumber", () => {
  it("keeps a finite number and drops anything else", () => {
    expect(readFiniteNumber(3)).toBe(3);
    expect(readFiniteNumber(Number.NaN)).toBeNull();
    expect(readFiniteNumber(null)).toBeNull();
    expect(readFiniteNumber(undefined)).toBeNull();
  });
});

describe("perRowOption", () => {
  it("prefers the per-row accessor, even when it answers nothing", () => {
    const row = { goal: 9 };
    expect(perRowOption(row, 5, undefined)).toBe(5);
    expect(perRowOption(row, 5, (each: { goal: number }) => each.goal)).toBe(9);
    expect(perRowOption(row, 5, () => null)).toBeNull();
    expect(perRowOption(row, undefined, undefined)).toBeUndefined();
  });
});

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
