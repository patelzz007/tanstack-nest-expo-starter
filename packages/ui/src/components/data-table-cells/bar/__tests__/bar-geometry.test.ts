import {
  barFraction,
  barSpan,
  barThickness,
  bulletBandOf,
  bulletBandSpans,
  readBarDomain,
  readBulletBands,
  stackedParts,
} from "@repo/ui/components/data-table-cells/bar/bar-geometry";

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

describe("readBulletBands", () => {
  const bands = [
    { upTo: 60, label: "Poor" },
    { upTo: 80, label: "Fair" },
    { upTo: 100, label: "Good" },
  ];

  it("reads one to five named bands in ascending order, and none as none", () => {
    expect(readBulletBands(bands)).toEqual(bands);
    expect(readBulletBands(undefined)).toEqual([]);
  });

  it("refuses bands it cannot draw", () => {
    expect(readBulletBands([])).toBeNull();
    expect(readBulletBands([...bands, ...bands])).toBeNull();
    expect(
      readBulletBands([
        { upTo: 80, label: "Fair" },
        { upTo: 60, label: "Poor" },
      ]),
    ).toBeNull();
    expect(
      readBulletBands([
        { upTo: 60, label: "Poor" },
        { upTo: 60, label: "Same" },
      ]),
    ).toBeNull();
    expect(readBulletBands([{ upTo: Number.NaN, label: "Odd" }])).toBeNull();
    expect(readBulletBands([{ upTo: 60, label: "" }])).toBeNull();
  });
});

describe("bulletBandOf and bulletBandSpans", () => {
  const bands = [
    { upTo: 60, label: "Poor" },
    { upTo: 80, label: "Fair" },
  ];

  it("finds the band a value falls in, the last for a value past every band, and none with no bands", () => {
    expect(bulletBandOf(10, bands)?.label).toBe("Poor");
    expect(bulletBandOf(60, bands)?.label).toBe("Fair");
    expect(bulletBandOf(95, bands)?.label).toBe("Fair");
    expect(bulletBandOf(95, [])).toBeNull();
  });

  it("lays the bands end to end from the track's start, clamped to the domain", () => {
    expect(bulletBandSpans(bands, { min: 0, max: 100, baseline: 0 })).toEqual([
      { start: 0, size: 0.6 },
      { start: 0.6, size: 0.8 - 0.6 },
    ]);
    expect(bulletBandSpans(bands, { min: 70, max: 100, baseline: 70 })).toEqual([
      { start: 0, size: 0 },
      { start: 0, size: 1 / 3 },
    ]);
  });
});

describe("stackedParts", () => {
  /** Each part's start and size. */
  function layout(values: readonly number[], scale: number): readonly (readonly [number, number])[] {
    return stackedParts(
      values.map((value) => ({ value })),
      scale,
    ).map((part) => [part.start, part.size]);
  }

  it("lays the parts end to end, each its share of the scale, keeping each item", () => {
    expect(layout([40, 35, 25], 100)).toEqual([
      [0, 0.4],
      [0.4, 0.35],
      [0.75, 0.25],
    ]);
    const email = { value: 1, label: "Email" };
    expect(stackedParts([email], 1).at(0)?.item).toBe(email);
  });

  it("cuts a stack past the scale at the track's end, and draws nothing on an empty scale", () => {
    expect(layout([60, 60], 100)).toEqual([
      [0, 0.6],
      [0.6, 0.4],
    ]);
    expect(layout([0, 0], 0)).toEqual([
      [0, 0],
      [0, 0],
    ]);
  });
});
