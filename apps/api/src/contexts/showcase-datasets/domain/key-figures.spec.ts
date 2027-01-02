import { keyFigureOf } from "./key-figures.js";
import type { DatasetRow } from "./showcase-dataset.js";

const ROWS: readonly DatasetRow[] = [
  { id: "A", mrr: 100, band: "high" },
  { id: "B", mrr: 300, band: null },
  { id: "C", mrr: null, band: "low" },
];

describe("a key figure", () => {
  it("sums, averages and compares the numbers of its column, times its factor", () => {
    expect(keyFigureOf(ROWS, { field: "mrr", aggregation: "sum", factor: 12 })).toBe(4800);
    expect(keyFigureOf(ROWS, { field: "mrr", aggregation: "average", factor: 1 })).toBe(200);
    expect(keyFigureOf(ROWS, { field: "mrr", aggregation: "min", factor: 1 })).toBe(100);
    expect(keyFigureOf(ROWS, { field: "mrr", aggregation: "max", factor: 1 })).toBe(300);
  });

  it("counts the rows with a value in its column", () => {
    expect(keyFigureOf(ROWS, { field: "band", aggregation: "count", factor: 1 })).toBe(2);
    expect(keyFigureOf(ROWS, { field: "missing", aggregation: "count", factor: 1 })).toBe(0);
  });

  it("is nought for a sum of nothing, and none for an average or a bound of nothing", () => {
    expect(keyFigureOf([], { field: "mrr", aggregation: "sum", factor: 1 })).toBe(0);
    expect(keyFigureOf([], { field: "mrr", aggregation: "average", factor: 1 })).toBeNull();
    expect(keyFigureOf([], { field: "mrr", aggregation: "max", factor: 1 })).toBeNull();
  });
});
