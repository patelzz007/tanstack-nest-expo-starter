// @vitest-environment node
// The row motion plan (#51 polish; rule 48): which rows fade in, glide, fade out and flash after a change, and when the
// rows hold still (the first render, reduced motion, no Web Animations API, a windowed body, a scroll in progress).
import { describe, expect, it } from "vite-plus/test";

import {
  planRowMotion,
  ROW_GHOST_LIMIT,
  ROW_MOTION,
  ROW_MOTION_LIMIT,
  type RowMotionContext,
  type RowMotionFrame,
} from "../row-motion";

/** Rows 40 px apart in `keys` order, all visible unless `hidden` names them, with the given statuses. */
function frameOf(
  keys: readonly string[],
  options: { readonly hidden?: readonly string[]; readonly statuses?: Readonly<Record<string, string>> } = {},
): RowMotionFrame {
  const hidden = new Set(options.hidden ?? []);
  return {
    keys,
    tops: new Map(keys.map((key: string, index: number): readonly [string, number] => [key, index * 40])),
    statuses: new Map(Object.entries(options.statuses ?? {})),
    visible: new Set(keys.filter((key: string): boolean => !hidden.has(key))),
  };
}

const LIVELY: RowMotionContext = {
  reduced: false,
  supported: true,
  windowed: false,
  scrolling: false,
  visibleHeight: 800,
  moves: true,
};

/** `count` row keys, `row:0` onwards. */
function keysOf(count: number, from = 0): readonly string[] {
  return Array.from({ length: count }, (_, index): string => `row:${String(from + index)}`);
}

describe("planRowMotion", () => {
  it("holds still on the first render, so a server-rendered table hydrates still", () => {
    expect(planRowMotion(null, frameOf(["row:a"]), LIVELY)).toStrictEqual({ kind: "still", reason: "first" });
  });

  it("holds still under reduced motion, without the Web Animations API, windowed and while scrolling", () => {
    const before = frameOf(["row:a", "row:b"]);
    const after = frameOf(["row:b", "row:a"]);
    expect(planRowMotion(before, after, { ...LIVELY, reduced: true })).toStrictEqual({ kind: "still", reason: "reduced" });
    expect(planRowMotion(before, after, { ...LIVELY, supported: false })).toStrictEqual({ kind: "still", reason: "unsupported" });
    expect(planRowMotion(before, after, { ...LIVELY, windowed: true })).toStrictEqual({ kind: "still", reason: "windowed" });
    expect(planRowMotion(before, after, { ...LIVELY, scrolling: true })).toStrictEqual({ kind: "still", reason: "scrolling" });
  });

  it("holds still when no row changed", () => {
    const frame = frameOf(["row:a", "row:b"], { statuses: { "row:a": "saved" } });
    expect(planRowMotion(frame, frame, LIVELY)).toStrictEqual({ kind: "still", reason: "unchanged" });
  });

  it("glides each row that moved (FLIP) by how far it moved, and fades in only the new visible rows", () => {
    const plan = planRowMotion(
      frameOf(["row:a", "row:b", "row:c"]),
      frameOf(["row:c", "row:a", "row:d", "row:e"], { hidden: ["row:e"] }),
      LIVELY,
    );
    expect(plan).toStrictEqual({
      kind: "animate",
      entering: ["row:d"],
      moving: [
        { key: "row:c", delta: 80 },
        { key: "row:a", delta: -40 },
      ],
      leaving: [{ key: "row:b", top: 40 }],
      flashing: [],
    });
  });

  it("moves no row less than a pixel, further than the visible band, or out of sight before and after", () => {
    const before: RowMotionFrame = {
      keys: ["row:a", "row:b", "row:c"],
      tops: new Map([
        ["row:a", 0.5],
        ["row:b", 2000],
        ["row:c", 900],
      ]),
      statuses: new Map(),
      visible: new Set(["row:a"]),
    };
    const after: RowMotionFrame = {
      keys: ["row:a", "row:b", "row:c"],
      tops: new Map([
        ["row:a", 0],
        ["row:b", 40],
        ["row:c", 950],
      ]),
      statuses: new Map(),
      visible: new Set(["row:a", "row:b"]),
    };
    expect(planRowMotion(before, after, LIVELY)).toStrictEqual({ kind: "still", reason: "unchanged" });
  });

  it("moves nothing where another part moves the rows, but still fades rows in and out", () => {
    const plan = planRowMotion(frameOf(["row:a", "row:b"]), frameOf(["row:b", "row:c"]), { ...LIVELY, moves: false });
    expect(plan).toStrictEqual({
      kind: "animate",
      entering: ["row:c"],
      moving: [],
      leaving: [{ key: "row:a", top: 0 }],
      flashing: [],
    });
  });

  it("fades a whole new page in with nothing left behind to move or fade out", () => {
    const plan = planRowMotion(frameOf(keysOf(10)), frameOf(keysOf(10, 10)), LIVELY);
    expect(plan).toStrictEqual({ kind: "animate", entering: keysOf(10, 10), moving: [], leaving: [], flashing: [] });
  });

  it("lets a large collapse go at once while the rows after it still close the gap", () => {
    const before = frameOf([...keysOf(ROW_GHOST_LIMIT + 1), "row:last"]);
    const after = frameOf(["row:last"]);
    const plan = planRowMotion(before, after, LIVELY);
    expect(plan).toStrictEqual({
      kind: "animate",
      entering: [],
      moving: [{ key: "row:last", delta: (ROW_GHOST_LIMIT + 1) * 40 }],
      leaving: [],
      flashing: [],
    });
  });

  it("fades out the rows that went, where they were, up to the limit", () => {
    const plan = planRowMotion(frameOf(["row:a", "row:b", "row:c"]), frameOf(["row:a"]), LIVELY);
    expect(plan).toMatchObject({
      leaving: [
        { key: "row:b", top: 40 },
        { key: "row:c", top: 80 },
      ],
    });
  });

  it("animates nothing in a change of more rows than the limit, but still flashes a status", () => {
    const before = frameOf(keysOf(ROW_MOTION_LIMIT + 2), { statuses: { "row:0": "saving" } });
    const after = frameOf(keysOf(ROW_MOTION_LIMIT + 2).toReversed(), { statuses: { "row:0": "saved" } });
    expect(planRowMotion(before, after, { ...LIVELY, visibleHeight: 10_000 })).toStrictEqual({
      kind: "animate",
      entering: [],
      moving: [],
      leaving: [],
      flashing: [{ key: "row:0", tone: "saved" }],
    });
  });

  it("flashes a row whose status just became saved or refused, never a new row or an unchanged status", () => {
    const before = frameOf(["row:a", "row:b", "row:c", "row:d"], {
      statuses: { "row:a": "saving", "row:b": "saving", "row:c": "saved", "row:d": "draft" },
    });
    const after = frameOf(["row:a", "row:b", "row:c", "row:d", "row:e"], {
      statuses: { "row:a": "saved", "row:b": "error", "row:c": "saved", "row:d": "saving", "row:e": "saved" },
    });
    expect(planRowMotion(before, after, LIVELY)).toMatchObject({
      entering: ["row:e"],
      flashing: [
        { key: "row:a", tone: "saved" },
        { key: "row:b", tone: "error" },
      ],
    });
  });
});

describe("ROW_MOTION", () => {
  it("keeps every row animation under 300 ms, on the kit's easing tokens, with no bounce", () => {
    for (const { duration, easing } of Object.values(ROW_MOTION)) {
      expect(duration).toBeLessThan(300);
      expect(easing).toMatch(/^cubic-bezier\((?:-?[\d.]+, ){3}-?[\d.]+\)$/u);
    }
    expect(ROW_MOTION.move.easing).toBe("cubic-bezier(0.23, 1, 0.32, 1)");
    expect(ROW_MOTION.exit.easing).toBe("cubic-bezier(0.7, 0, 0.84, 0)");
  });
});
