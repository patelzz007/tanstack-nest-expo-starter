// A dataset's rows, made all at once (most scenarios) or one at a time on demand (the inventory, the audit log and the
// prospect database, up to 100,000 rows for virtualisation). A lazy row is made from its own seed, so reading row
// 99,999 never makes the rows before it, and reading it twice gives the same row.

/** The rows of a dataset: how many there are, one by index, a window of them, or all of them. */
export interface SampleRows<TRow> {
  readonly length: number;
  /** The row at `index`, or `undefined` past either end (a negative index is past the start). */
  readonly at: (index: number) => TRow | undefined;
  /** The rows from `start` (included) to `end` (excluded), clamped to the rows that exist. */
  readonly slice: (start: number, end?: number) => TRow[];
  /** Every row, in order. For a lazy dataset this makes them all; prefer `slice` for a page or a window. */
  readonly toArray: () => TRow[];
}

/** A window `[start, end)` clamped to `0…length`, with an `end` left out meaning the length. */
function clampWindow(length: number, start: number, end: number | undefined): { start: number; end: number } {
  const from = Math.min(Math.max(0, Math.floor(start)), length);
  const to = Math.min(Math.max(from, Math.floor(end ?? length)), length);
  return { start: from, end: to };
}

/** Rows already made. The list is copied, so the caller's array and the rows' stay apart. */
export function eagerRows<TRow>(rows: readonly TRow[]): SampleRows<TRow> {
  const held = [...rows];
  return {
    length: held.length,
    at: (index): TRow | undefined => (Number.isInteger(index) && index >= 0 ? held.at(index) : undefined),
    slice: (start, end): TRow[] => {
      const window = clampWindow(held.length, start, end);
      return held.slice(window.start, window.end);
    },
    toArray: (): TRow[] => [...held],
  };
}

/** `length` rows made on demand by `rowAt`, which must be a pure function of the index. */
export function lazyRows<TRow>(length: number, rowAt: (index: number) => TRow): SampleRows<TRow> {
  const make = (start: number, end: number): TRow[] =>
    Array.from({ length: end - start }, (_, offset): TRow => rowAt(start + offset));
  return {
    length,
    at: (index): TRow | undefined => (Number.isInteger(index) && index >= 0 && index < length ? rowAt(index) : undefined),
    slice: (start, end): TRow[] => {
      const window = clampWindow(length, start, end);
      return make(window.start, window.end);
    },
    toArray: (): TRow[] => make(0, length),
  };
}
