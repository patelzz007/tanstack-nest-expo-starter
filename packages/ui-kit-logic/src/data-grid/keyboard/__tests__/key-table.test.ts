import { describe, expect, it } from "vite-plus/test";

import { GRID_KEY_BINDINGS, type GridKeyBinding } from "../key-map";
import { formatGridKeyBinding, gridKeyTableRows, renderGridKeyTable } from "../key-table";
import { resolveGridKey } from "../resolve-key";

/** A binding of the map, found by its action and key. */
function binding(action: string, key: string, shift = false): GridKeyBinding {
  const found = GRID_KEY_BINDINGS.find((entry) => entry.action === action && entry.key === key && entry.shift === shift);
  if (found === undefined) {
    throw new Error(`no binding for ${action}`);
  }
  return found;
}

describe("the keyboard table", () => {
  it("writes a binding as each platform shows it", () => {
    expect(formatGridKeyBinding(binding("Redo", "z", true), "other")).toBe("Ctrl+Shift+Z");
    expect(formatGridKeyBinding(binding("Redo", "z", true), "mac")).toBe("⌘⇧Z");
    expect(formatGridKeyBinding(binding("Move one cell", "ArrowUp"), "mac")).toBe("↑");
    expect(formatGridKeyBinding(binding("Next cell down the column (inside a range: cycle through it)", "Enter"), "mac")).toBe(
      "Return",
    );
    expect(formatGridKeyBinding(binding("Next cell down the column (inside a range: cycle through it)", "Enter"), "other")).toBe(
      "Enter",
    );
    expect(formatGridKeyBinding(binding("Select the whole columns", " "), "other")).toBe("Ctrl+Space");
    expect(formatGridKeyBinding(binding("Clear the selected cells", "Backspace"), "mac")).toBe("⌫");
  });

  it("has one row per action, with every key of that action", () => {
    const rows = gridKeyTableRows();
    expect(new Set(rows.map((row) => row.action)).size).toBe(rows.length);
    expect(rows.find((row) => row.action === "Redo")).toEqual({
      action: "Redo",
      other: ["Ctrl+Y", "Ctrl+Shift+Z"],
      mac: ["⌘Y", "⌘⇧Z"],
    });
    expect(rows.find((row) => row.action === "Move one cell")?.other).toEqual(["↑", "↓", "←", "→"]);
  });

  it("renders Markdown with a header and a row per action", () => {
    const table = renderGridKeyTable().split("\n");
    expect(table.slice(0, 2)).toEqual(["| Action | Windows and Linux | macOS |", "| --- | --- | --- |"]);
    expect(table).toContain("| Copy | `Ctrl+C` | `⌘C` |");
    expect(table).toHaveLength(gridKeyTableRows().length + 2);
  });

  it("documents only keys that resolve to their own command, so the table cannot promise a key that does nothing", () => {
    for (const entry of GRID_KEY_BINDINGS) {
      for (const platform of ["mac", "other"] satisfies ("mac" | "other")[]) {
        const input = {
          key: entry.key,
          shiftKey: entry.shift,
          ctrlKey: platform === "other" && entry.modifier,
          metaKey: platform === "mac" && entry.modifier,
          altKey: false,
        };
        expect(resolveGridKey(input, { platform })).toEqual(entry.command);
      }
    }
  });
});
