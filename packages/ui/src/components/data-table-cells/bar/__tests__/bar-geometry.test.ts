import { barFraction, barSpan, barThickness, readBarDomain } from "@repo/ui/components/data-table-cells/bar/bar-geometry";

describe("readBarDomain", () => {
  it("starts a value bar at its minimum", () => {
    expect(readBarDomain(0, 1000, "value")).toEqual({ min: 0, max: 1000, baseline: 0 });
    expect(readBarDomain(200, 1000, "value")).toEqual({ min: 200, max: 1000, baseline: 200 });
  });

  it("starts a diverging bar at zero, held inside the range", () => {
    expect(readBarDomain(-100, 100, "diverging")).toEqual({ min: -100, max: 100, baseline: 0 });
    expect(readBarDomain(10, 100, "diverging")).toEqual({ min: 10, max: 100, baseline: 10 });
    expect(readBarDomain(-100, -10, "diverging")).toEqual({ min: -100, max: -10, baseline: -10 });
  });

  it("refuses a range it cannot draw", () => {
    expect(readBarDomain(5, 5, "value")).toBeNull();
    expect(readBarDomain(5, 1, "value")).toBeNull();
    expect(readBarDomain(Number.NaN, 1, "value")).toBeNull();
    expect(readBarDomain(0, Number.POSITIVE_INFINITY, "diverging")).toBeNull();
  });
});

describe("barFraction", () => {
  it("is the clamped position of a value along the domain", () => {
    const domain = { min: -100, max: 100, baseline: 0 };
    expect(barFraction(0, domain)).toBe(0.5);
    expect(barFraction(50, domain)).toBe(0.75);
    expect(barFraction(500, domain)).toBe(1);
    expect(barFraction(-500, domain)).toBe(0);
  });
});

describe("barSpan", () => {
  it("runs from the baseline to the value, either way", () => {
    const diverging = { min: -100, max: 100, baseline: 0 };
    expect(barSpan(50, diverging)).toEqual({ start: 0.5, size: 0.25 });
    expect(barSpan(-50, diverging)).toEqual({ start: 0.25, size: 0.25 });
    expect(barSpan(-500, diverging)).toEqual({ start: 0, size: 0.5 });
    const value = { min: 0, max: 1000, baseline: 0 };
    expect(barSpan(950, value)).toEqual({ start: 0, size: 0.95 });
    expect(barSpan(-5, value)).toEqual({ start: 0, size: 0 });
  });
});

describe("barThickness", () => {
  it("is three fifths of the chart height", () => {
    expect(barThickness(14)).toBe(8);
    expect(barThickness(18)).toBe(11);
    expect(barThickness(24)).toBe(14);
  });
});
