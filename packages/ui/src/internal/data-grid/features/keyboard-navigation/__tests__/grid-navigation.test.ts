import {
  nextGridPosition,
  type GridNavigationBounds,
} from "@repo/ui/internal/data-grid/features/keyboard-navigation/grid-navigation";
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

const bounds: GridNavigationBounds = { rows: 10, columns: 4, pageRows: 3, rtl: false };
const at = { row: 5, column: 2 };

describe("nextGridPosition", () => {
  it("moves one cell with the arrows, swapping left and right in a right-to-left page", () => {
    expect(nextGridPosition({ key: "ArrowUp", command: false }, at, bounds)).toEqual({ row: 4, column: 2 });
    expect(nextGridPosition({ key: "ArrowDown", command: false }, at, bounds)).toEqual({ row: 6, column: 2 });
    expect(nextGridPosition({ key: "ArrowLeft", command: false }, at, bounds)).toEqual({ row: 5, column: 1 });
    expect(nextGridPosition({ key: "ArrowRight", command: false }, at, bounds)).toEqual({ row: 5, column: 3 });
    const rtl = { ...bounds, rtl: true };
    expect(nextGridPosition({ key: "ArrowLeft", command: false }, at, rtl)).toEqual({ row: 5, column: 3 });
    expect(nextGridPosition({ key: "ArrowRight", command: false }, at, rtl)).toEqual({ row: 5, column: 1 });
  });

  it("moves a page of rows, and to the row's or the grid's ends", () => {
    expect(nextGridPosition({ key: "PageUp", command: false }, at, bounds)).toEqual({ row: 2, column: 2 });
    expect(nextGridPosition({ key: "PageDown", command: false }, at, bounds)).toEqual({ row: 8, column: 2 });
    expect(nextGridPosition({ key: "Home", command: false }, at, bounds)).toEqual({ row: 5, column: 0 });
    expect(nextGridPosition({ key: "End", command: false }, at, bounds)).toEqual({ row: 5, column: 3 });
    expect(nextGridPosition({ key: "Home", command: true }, at, bounds)).toEqual({ row: 0, column: 0 });
    expect(nextGridPosition({ key: "End", command: true }, at, bounds)).toEqual({ row: 9, column: 3 });
  });

  it("stops at the edges, and leaves other keys and an empty grid alone", () => {
    expect(nextGridPosition({ key: "ArrowUp", command: false }, { row: 0, column: 0 }, bounds)).toEqual({ row: 0, column: 0 });
    expect(nextGridPosition({ key: "PageDown", command: false }, { row: 9, column: 3 }, bounds)).toEqual({ row: 9, column: 3 });
    expect(nextGridPosition({ key: "Enter", command: false }, at, bounds)).toBeNull();
    expect(nextGridPosition({ key: "ArrowDown", command: false }, at, { ...bounds, rows: 0 })).toBeNull();
    expect(nextGridPosition({ key: "ArrowDown", command: false }, at, { ...bounds, columns: 0 })).toBeNull();
  });

  it("always lands inside the grid, even from a position the grid has shrunk past", () => {
    const key = fc.constantFrom("ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown", "Home", "End");
    fc.assert(
      fc.property(
        key,
        fc.boolean(),
        fc.integer({ min: -5, max: 60 }),
        fc.integer({ min: -5, max: 60 }),
        fc.integer({ min: 1, max: 50 }),
        fc.integer({ min: 1, max: 50 }),
        fc.integer({ min: 1, max: 20 }),
        fc.boolean(),
        (name, command, row, column, rows, columns, pageRows, rtl) => {
          const next = nextGridPosition({ key: name, command }, { row, column }, { rows, columns, pageRows, rtl });
          return next !== null && next.row >= 0 && next.row < rows && next.column >= 0 && next.column < columns;
        },
      ),
    );
  });
});
