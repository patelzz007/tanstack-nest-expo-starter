import { resolveGridKey, type GridKeyCommand } from "@repo/ui-kit-logic";
import {
  nextGridPosition,
  type GridNavigationBounds,
} from "@repo/ui/internal/data-grid/features/keyboard-navigation/grid-navigation";
import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

const bounds: GridNavigationBounds = { rows: 10, columns: 4, pageRows: 3 };
const at = { row: 5, column: 2 };

/** The command the sheet's key map gives a key, on a platform whose shortcut modifier is Ctrl. */
function key(
  name: string,
  options: { readonly ctrl?: boolean; readonly shift?: boolean; readonly rtl?: boolean } = {},
): GridKeyCommand {
  const command = resolveGridKey(
    { key: name, shiftKey: options.shift ?? false, ctrlKey: options.ctrl ?? false, metaKey: false, altKey: false },
    { platform: "other", direction: options.rtl === true ? "rtl" : "ltr" },
  );
  if (command === null) throw new Error(`No command for ${name}`);
  return command;
}

describe("nextGridPosition", () => {
  it("moves one cell with the arrows, swapping left and right in a right-to-left page", () => {
    expect(nextGridPosition(key("ArrowUp"), at, bounds)).toEqual({ row: 4, column: 2 });
    expect(nextGridPosition(key("ArrowDown"), at, bounds)).toEqual({ row: 6, column: 2 });
    expect(nextGridPosition(key("ArrowLeft"), at, bounds)).toEqual({ row: 5, column: 1 });
    expect(nextGridPosition(key("ArrowRight"), at, bounds)).toEqual({ row: 5, column: 3 });
    expect(nextGridPosition(key("ArrowLeft", { rtl: true }), at, bounds)).toEqual({ row: 5, column: 3 });
    expect(nextGridPosition(key("ArrowRight", { rtl: true }), at, bounds)).toEqual({ row: 5, column: 1 });
    expect(nextGridPosition(key("ArrowDown", { shift: true }), at, bounds)).toEqual({ row: 6, column: 2 });
  });

  it("jumps to the grid's edge with the shortcut modifier and an arrow", () => {
    expect(nextGridPosition(key("ArrowUp", { ctrl: true }), at, bounds)).toEqual({ row: 0, column: 2 });
    expect(nextGridPosition(key("ArrowDown", { ctrl: true }), at, bounds)).toEqual({ row: 9, column: 2 });
    expect(nextGridPosition(key("ArrowLeft", { ctrl: true }), at, bounds)).toEqual({ row: 5, column: 0 });
    expect(nextGridPosition(key("ArrowRight", { ctrl: true }), at, bounds)).toEqual({ row: 5, column: 3 });
  });

  it("moves a page of rows, and to the row's or the grid's ends", () => {
    expect(nextGridPosition(key("PageUp"), at, bounds)).toEqual({ row: 2, column: 2 });
    expect(nextGridPosition(key("PageDown"), at, bounds)).toEqual({ row: 8, column: 2 });
    expect(nextGridPosition(key("Home"), at, bounds)).toEqual({ row: 5, column: 0 });
    expect(nextGridPosition(key("End"), at, bounds)).toEqual({ row: 5, column: 3 });
    expect(nextGridPosition(key("Home", { ctrl: true }), at, bounds)).toEqual({ row: 0, column: 0 });
    expect(nextGridPosition(key("End", { ctrl: true }), at, bounds)).toEqual({ row: 9, column: 3 });
  });

  it("stops at the edges, and leaves other commands and an empty grid alone", () => {
    expect(nextGridPosition(key("ArrowUp"), { row: 0, column: 0 }, bounds)).toEqual({ row: 0, column: 0 });
    expect(nextGridPosition(key("PageDown"), { row: 9, column: 3 }, bounds)).toEqual({ row: 9, column: 3 });
    expect(nextGridPosition(key("Enter"), at, bounds)).toBeNull();
    expect(nextGridPosition(key("c", { ctrl: true }), at, bounds)).toBeNull();
    expect(nextGridPosition(key("ArrowDown"), at, { ...bounds, rows: 0 })).toBeNull();
    expect(nextGridPosition(key("ArrowDown"), at, { ...bounds, columns: 0 })).toBeNull();
  });

  it("always lands inside the grid, even from a position the grid has shrunk past", () => {
    const name = fc.constantFrom("ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown", "Home", "End");
    fc.assert(
      fc.property(
        name,
        fc.boolean(),
        fc.boolean(),
        fc.integer({ min: -5, max: 60 }),
        fc.integer({ min: -5, max: 60 }),
        fc.integer({ min: 1, max: 50 }),
        fc.integer({ min: 1, max: 50 }),
        fc.integer({ min: 1, max: 20 }),
        (keyName, ctrl, rtl, row, column, rows, columns, pageRows) => {
          // Ctrl with PageUp or PageDown is no binding of the map, so it is not a move.
          const paging = keyName === "PageUp" || keyName === "PageDown";
          const next = nextGridPosition(
            key(keyName, { ctrl: ctrl && !paging, rtl }),
            { row, column },
            { rows, columns, pageRows },
          );
          return next !== null && next.row >= 0 && next.row < rows && next.column >= 0 && next.column < columns;
        },
      ),
    );
  });
});
