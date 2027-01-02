import {
  axisFraction,
  labelCounts,
  MIN_STRIP_TILE_PX,
  readStripAxis,
  stripTileWidth,
  stripWidth,
  swarmLayout,
  type SwarmDot,
} from "@repo/ui/components/data-table-cells/strip/strip-geometry";
import * as fc from "fast-check";

describe("stripWidth and stripTileWidth", () => {
  it("lets a strip spread twice as wide as an in-cell chart", () => {
    expect(stripWidth(80)).toBe(160);
  });

  it("keeps a tile's full size while the tiles fit, then narrows them, never below a sliver", () => {
    expect(stripTileWidth(5, 10, 160)).toBe(10);
    expect(stripTileWidth(12, 10, 160)).toBe(10);
    expect(stripTileWidth(26, 10, 160)).toBe(5);
    expect(stripTileWidth(52, 10, 160)).toBe(2);
    expect(stripTileWidth(120, 10, 160)).toBe(MIN_STRIP_TILE_PX);
    expect(stripTileWidth(0, 10, 160)).toBe(10);
  });

  it("never lays out more than the strip's width while the tiles can shrink to fit", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 53 }), fc.integer({ min: 4, max: 16 }), (count, tilePx) => {
        const width = stripTileWidth(count, tilePx, 160);
        expect(width).toBeGreaterThanOrEqual(MIN_STRIP_TILE_PX);
        expect(width).toBeLessThanOrEqual(tilePx);
        expect(count * width + (count - 1)).toBeLessThanOrEqual(160);
      }),
    );
  });
});

describe("labelCounts", () => {
  it("counts each label, in the order labels first appear", () => {
    expect(labelCounts(["None", "Open", "None", "Due", "Open", "None"])).toEqual([
      ["None", 3],
      ["Open", 2],
      ["Due", 1],
    ]);
    expect(labelCounts([])).toEqual([]);
  });

  it("is safe for keys such as __proto__", () => {
    expect(labelCounts(["__proto__", "__proto__", "constructor"])).toEqual([
      ["__proto__", 2],
      ["constructor", 1],
    ]);
  });
});

describe("readStripAxis and axisFraction", () => {
  it("reads a drawable axis and refuses one it cannot draw", () => {
    expect(readStripAxis(0, 100)).toEqual({ min: 0, max: 100 });
    expect(readStripAxis(5, 5)).toBeNull();
    expect(readStripAxis(5, 1)).toBeNull();
    expect(readStripAxis(Number.NaN, 1)).toBeNull();
    expect(readStripAxis(0, Number.POSITIVE_INFINITY)).toBeNull();
  });

  it("places a value along the axis, clamped to its ends", () => {
    const axis = { min: 0, max: 100 };
    expect(axisFraction(25, axis)).toBe(0.25);
    expect(axisFraction(-5, axis)).toBe(0);
    expect(axisFraction(150, axis)).toBe(1);
  });
});

describe("swarmLayout", () => {
  const axis = { min: 0, max: 100 };
  const box = { width: 160, height: 18 };

  it("puts far-apart marks on the centre line, left to right", () => {
    expect(swarmLayout([90, 10, 50], axis, box, 2.5)).toEqual([
      { x: 18.8, y: 9 },
      { x: 80, y: 9 },
      { x: 141.2, y: 9 },
    ]);
  });

  it("steps marks that would overlap onto the lanes above and below", () => {
    expect(swarmLayout([50, 50, 50], axis, box, 2.5)).toEqual([
      { x: 80, y: 9 },
      { x: 80, y: 4 },
      { x: 80, y: 14 },
    ]);
  });

  it("puts a mark with no free lane back on the centre line", () => {
    expect(swarmLayout([50, 50, 50, 50], axis, box, 2.5)).toEqual([
      { x: 80, y: 9 },
      { x: 80, y: 4 },
      { x: 80, y: 14 },
      { x: 80, y: 9 },
    ]);
  });

  it("keeps every mark inside the box and never overlaps marks that found a lane", () => {
    fc.assert(
      fc.property(fc.array(fc.double({ min: -50, max: 150, noNaN: true }), { maxLength: 40 }), (points) => {
        const dots = swarmLayout(points, axis, box, 2.5);
        expect(dots).toHaveLength(points.length);
        for (const dot of dots) {
          expect(dot.x).toBeGreaterThanOrEqual(3.5);
          expect(dot.x).toBeLessThanOrEqual(156.5);
          expect(dot.y).toBeGreaterThanOrEqual(2.5);
          expect(dot.y).toBeLessThanOrEqual(15.5);
        }
        const offCentre = dots.filter((dot: SwarmDot) => dot.y !== 9);
        for (const [index, dot] of offCentre.entries()) {
          for (const other of offCentre.slice(index + 1)) {
            expect((dot.x - other.x) ** 2 + (dot.y - other.y) ** 2).toBeGreaterThanOrEqual(4.99 ** 2 - 0.01);
          }
        }
      }),
    );
  });
});
