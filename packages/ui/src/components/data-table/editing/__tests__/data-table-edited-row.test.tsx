// A row's flash after a save settles: each cell animates the tone's tint, with the row motion's timing, unless motion is
// reduced, the browser cannot animate, or the theme gives no tint.
import { flashEditedRow } from "@repo/ui/components/data-table/editing/data-table-edited-row";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

/** A row of two cells, whose cells record what they are asked to animate. */
function rowWith(tint: string): { readonly row: HTMLTableRowElement; readonly animated: Keyframe[][] } {
  const animated: Keyframe[][] = [];
  const table = document.createElement("table");
  const row = table.insertRow();
  row.style.setProperty("--data-table-flash-saved", tint);
  for (const index of [0, 1]) {
    const cell = row.insertCell(index);
    Reflect.set(cell, "animate", (frames: Keyframe[]) => void animated.push(frames));
  }
  Reflect.set(row, "animate", () => undefined);
  document.body.append(table);
  return { row, animated };
}

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("a row's edit flash", () => {
  it("animates each cell from the tone's tint", () => {
    const { row, animated } = rowWith("rgb(1, 2, 3)");
    flashEditedRow(row, "saved");
    expect(animated).toEqual([
      [{ backgroundColor: "rgb(1, 2, 3)" }, {}],
      [{ backgroundColor: "rgb(1, 2, 3)" }, {}],
    ]);
  });

  it("does nothing without a tint, under reduced motion, or where nothing animates", () => {
    const { row, animated } = rowWith("");
    flashEditedRow(row, "error");
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const tinted = rowWith("red");
    flashEditedRow(tinted.row, "saved");
    flashEditedRow(document.createElement("table").insertRow(), "saved");
    expect([...animated, ...tinted.animated]).toEqual([]);
  });
});
