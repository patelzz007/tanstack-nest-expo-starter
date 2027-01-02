// ============================================
// data-table-cells/strip/strip-geometry.ts — the layout of a strip's tiles, and of marks on a shared axis
// ============================================
// Pure functions, no React. A strip is bounded (`MAX_STRIP_ITEMS`) before it is laid out; tiles shrink to fit the
// strip's width down to a sliver; marks on a shared axis are placed by the axis the column gives (so rows compare),
// clamped for drawing only, and a swarm's marks step up and down out of each other's way instead of hiding each other.

/** The most items (tiles, images or marks) a strip reads: a year of weeks with room to spare. */
export const MAX_STRIP_ITEMS = 120;

/** The space between two tiles, in pixels. */
export const STRIP_TILE_GAP_PX = 1;

/** The thinnest a tile gets, in pixels, so every tile stays visible. */
export const MIN_STRIP_TILE_PX = 2;

/** How many times wider than an in-cell chart a strip may be: it spreads a whole period across the cell. */
const STRIP_WIDTH_FACTOR = 2;

/** The widest a strip is for a chart width, in pixels. */
export function stripWidth(chartWidthPx: number): number {
  return chartWidthPx * STRIP_WIDTH_FACTOR;
}

/** Each tile's width: its full size when `count` of them fit in `maxWidthPx`, else narrower, but never below a sliver. */
export function stripTileWidth(count: number, tilePx: number, maxWidthPx: number): number {
  const fitting = Math.floor((maxWidthPx - (Math.max(1, count) - 1) * STRIP_TILE_GAP_PX) / Math.max(1, count));
  return Math.max(MIN_STRIP_TILE_PX, Math.min(tilePx, fitting));
}

/** Each distinct label and how many times it appears, in the order labels first appear. */
export function labelCounts(labels: readonly string[]): readonly (readonly [string, number])[] {
  const counts = new Map<string, number>();
  for (const label of labels) {
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts.entries()];
}

/** A shared axis: both ends finite and `max` above `min`. */
export interface StripAxis {
  readonly min: number;
  readonly max: number;
}

/** The axis from `min` to `max`, or `null` when it cannot be drawn (an end not finite, or `max <= min`). */
export function readStripAxis(min: number, max: number): StripAxis | null {
  return Number.isFinite(min) && Number.isFinite(max) && max > min ? { min, max } : null;
}

/** Where `value` sits along `axis`, from 0 to 1, clamped so a value off the axis is drawn at its end. */
export function axisFraction(value: number, axis: StripAxis): number {
  return Math.min(1, Math.max(0, (value - axis.min) / (axis.max - axis.min)));
}

/** The drawing box of a swarm, in pixels. */
export interface SwarmBox {
  readonly width: number;
  readonly height: number;
}

/** One mark of a swarm: its centre in the box. */
export interface SwarmDot {
  readonly x: number;
  readonly y: number;
}

/** `value` rounded to two decimals, to keep SVG text short. */
function rounded(value: number): number {
  return Math.round(value * 100) / 100;
}

/** The vertical offsets a mark may take from the centre line, nearest first: 0, -step, +step, -2·step, … */
function laneOffsets(step: number, reach: number): readonly number[] {
  const offsets = [0];
  for (let lane = 1; lane * step <= reach; lane += 1) {
    offsets.push(-lane * step, lane * step);
  }
  return offsets;
}

/** Whether a mark at `x`, `y` would overlap one of `placed` (marks of radius `radius`). */
function overlaps(x: number, y: number, placed: readonly SwarmDot[], radius: number): boolean {
  const reach = 2 * radius - 0.01;
  return placed.some((dot) => (dot.x - x) ** 2 + (dot.y - y) ** 2 < reach * reach);
}

/**
 * The marks of `points` along `axis` in `box`: each at its value across the box, on the centre line when it is free,
 * else on the nearest lane above or below that is (a beeswarm). A mark with no free lane sits on the centre line.
 * Marks come out left to right.
 */
export function swarmLayout(points: readonly number[], axis: StripAxis, box: SwarmBox, radius: number): readonly SwarmDot[] {
  const padding = radius + 1;
  const centre = box.height / 2;
  const offsets = laneOffsets(2 * radius, centre - radius);
  const xs = points
    .map((point) => rounded(padding + axisFraction(point, axis) * (box.width - 2 * padding)))
    .toSorted((first, second) => first - second);
  const placed: SwarmDot[] = [];
  for (const x of xs) {
    const offset = offsets.find((candidate) => !overlaps(x, centre + candidate, placed, radius)) ?? 0;
    placed.push({ x, y: rounded(centre + offset) });
  }
  return placed;
}
