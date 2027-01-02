import { describe, expect, it } from "vite-plus/test";

import { resolveGridKey, type GridKeyInput } from "../../keyboard/resolve-key";
import { GridCellEditCommandSchema, gridCellEditCommand } from "../edit-command";
import { gridCellKeyAction, gridEditorKeyAction } from "../edit-keys";

/** A key press with no modifiers but those given. */
function key(value: string, modifiers: Partial<GridKeyInput> = {}): GridKeyInput {
  return { key: value, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...modifiers };
}

/** What a key does on a cell, on a platform. */
function onCell(input: GridKeyInput, platform: "mac" | "other" = "other") {
  return gridCellKeyAction(resolveGridKey(input, { platform }));
}

/** What a key does in an editor. */
function inEditor(input: GridKeyInput) {
  return gridEditorKeyAction(resolveGridKey(input, { platform: "other" }));
}

describe("the keys on an editable cell", () => {
  it("open the editor with Enter, F2 or a typed character", () => {
    expect(onCell(key("Enter"))).toEqual({ kind: "start", seed: null });
    expect(onCell(key("F2"))).toEqual({ kind: "start", seed: null });
    expect(onCell(key("k"))).toEqual({ kind: "start", seed: "k" });
    expect(onCell(key(" "))).toBeNull();
    expect(onCell(key("Enter", { shiftKey: true }))).toBeNull();
    expect(onCell(key("ArrowDown"))).toBeNull();
    expect(gridCellKeyAction(null)).toBeNull();
  });

  it("undo and redo with Cmd on macOS and Ctrl elsewhere", () => {
    expect(onCell(key("z", { metaKey: true }), "mac")).toEqual({ kind: "undo" });
    expect(onCell(key("z", { ctrlKey: true }), "mac")).toBeNull();
    expect(onCell(key("z", { ctrlKey: true }))).toEqual({ kind: "undo" });
    expect(onCell(key("y", { ctrlKey: true }))).toEqual({ kind: "redo" });
    expect(onCell(key("z", { metaKey: true, shiftKey: true }), "mac")).toEqual({ kind: "redo" });
  });
});

describe("the keys in an editor", () => {
  it("commit and move with Enter and Tab, and cancel with Escape", () => {
    expect(inEditor(key("Enter"))).toEqual({ kind: "commit", move: "down" });
    expect(inEditor(key("Enter", { shiftKey: true }))).toEqual({ kind: "commit", move: "up" });
    expect(inEditor(key("Tab"))).toEqual({ kind: "commit", move: "next" });
    expect(inEditor(key("Tab", { shiftKey: true }))).toEqual({ kind: "commit", move: "previous" });
    expect(inEditor(key("Escape"))).toEqual({ kind: "cancel" });
    expect(inEditor(key("ArrowLeft"))).toBeNull();
    expect(gridEditorKeyAction(null)).toBeNull();
  });
});

describe("the cell edit command", () => {
  it("names the cell, the value, what it replaces and where it came from, within bounds", () => {
    const command = gridCellEditCommand("c1", {
      cell: { rowId: "r1", columnId: "title" },
      value: "New",
      previous: "Old",
      origin: "undo",
    });
    expect(command).toEqual({
      type: "cell.edit",
      commandId: "c1",
      rowId: "r1",
      columnId: "title",
      value: "New",
      previous: "Old",
      origin: "undo",
    });
    expect(GridCellEditCommandSchema.safeParse(command).success).toBe(true);
    expect(GridCellEditCommandSchema.safeParse({ ...command, rowId: "" }).success).toBe(false);
  });
});
