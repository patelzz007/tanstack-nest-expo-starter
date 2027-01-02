// Spec §11.3, items 1-15, as pure domain scenarios: a person's clicks, drags and key presses driven through the
// selection, the keyboard map, the clipboard, the edit session and the document, with no DOM. Each scenario runs with
// macOS keys (Cmd) and with Windows and Linux keys (Ctrl), separately.

import { describe, expect, it } from "vite-plus/test";

import type { GridPlatform } from "../keyboard/grid-platform";
import type { GridKeyCommand } from "../keyboard/key-map";
import { navigateGridSelection } from "../keyboard/navigation";
import { resolveGridKey } from "../keyboard/resolve-key";
import {
  activeGridRange,
  extendGridSelection,
  gridCellAt,
  gridRangeBlock,
  gridRangeBounds,
  selectGridCell,
  type GridCellRef,
  type GridCellSelection,
} from "../selection/cell-selection";
import { createGridSelectionLayout, gridColumnRegion, type GridSelectionLayout } from "../selection/selection-layout";
import {
  copyGridSelection,
  gridClearCommand,
  gridPasteCommand,
  gridPasteTarget,
  previewGridPaste,
  type GridCellValidator,
} from "../transactions/clipboard";
import type { GridCommand } from "../transactions/commands";
import {
  beginGridEdit,
  cancelGridEdit,
  commitGridEdit,
  updateGridEditDraft,
  type GridEditCheck,
  type GridEditSession,
} from "../transactions/edit-session";
import {
  createGridDocument,
  executeGridTransaction,
  redoGridDocument,
  retryGridIssue,
  settleGridTransaction,
  undoGridDocument,
  type GridDocument,
  type GridDocumentResult,
  type GridSyncMode,
} from "../transactions/grid-document";
import { createGridRecordModel, gridCellValue, type GridCellValue } from "../transactions/record-model";
import { gridApplied, gridRejected } from "../types/grid-command";

const COLUMNS = ["name", "qty", "price"];

/** Whole numbers for `qty` and `price`, text for `name`. */
const validator: GridCellValidator = {
  parse: ({ columnId, text }) => {
    if (columnId === "name") {
      return { ok: true, value: text };
    }
    const value = Number(text);
    return text !== "" && Number.isInteger(value)
      ? { ok: true, value }
      : { ok: false, reason: "invalid", message: "Enter a whole number" };
  },
};

/** The same check, for the editor. */
function check(columnId: string): (draft: string) => GridEditCheck {
  return (draft) => {
    const parsed = validator.parse({ rowId: "", columnId, text: draft });
    return parsed.ok ? { kind: "valid", value: parsed.value } : { kind: "invalid", message: parsed.message };
  };
}

/** A spreadsheet as a person drives it: the layout, the selection, the document, the open editor and the clipboard. */
class Sheet {
  public layout: GridSelectionLayout;
  public selection: GridCellSelection | null = null;
  public document: GridDocument;
  public editor: GridEditSession = { status: "idle" };
  public clipboard: readonly (readonly string[])[] = [];
  public sent: string[] = [];
  private serial = 0;
  private readonly platform: GridPlatform;

  /** A sheet of `rows` rows on a platform, synced locally or with a server. */
  public constructor(
    platform: GridPlatform,
    rowCount: number,
    mode: GridSyncMode,
    pinned: { start: number; end: number } = { start: 0, end: 0 },
  ) {
    this.platform = platform;
    const rowIds = Array.from({ length: rowCount }, (_, index) => `r${String(index)}`);
    this.layout = createGridSelectionLayout({
      rowIds,
      columnIds: COLUMNS,
      pinnedStartColumnCount: pinned.start,
      pinnedEndColumnCount: pinned.end,
    });
    // The first 50 rows hold "Item n" and a quantity; the rest are empty.
    const rows = rowIds.map((rowId, index) => ({
      rowId,
      values:
        index < 50
          ? [
              { columnId: "name", value: `Item ${String(index + 1)}` },
              { columnId: "qty", value: index },
            ]
          : [],
    }));
    this.document = createGridDocument(createGridRecordModel(COLUMNS, rows), { mode });
  }

  /** The cell at indices. */
  public cell(rowIndex: number, columnIndex: number): GridCellRef {
    const cell = gridCellAt(this.layout, rowIndex, columnIndex);
    if (cell === null) {
      throw new Error("no such cell");
    }
    return cell;
  }

  /** A click on a cell (1). */
  public click(rowIndex: number, columnIndex: number, shift = false): void {
    const cell = this.cell(rowIndex, columnIndex);
    this.selection =
      shift && this.selection !== null ? extendGridSelection(this.selection, this.layout, cell) : selectGridCell(cell);
  }

  /** A drag from one cell over others (3). */
  public drag(from: readonly [number, number], ...over: (readonly [number, number])[]): void {
    const [row, column] = from;
    this.click(row, column);
    for (const [overRow, overColumn] of over) {
      this.click(overRow, overColumn, true);
    }
  }

  /** A key press with the platform's own modifiers. */
  public press(
    key: string,
    modifiers: { readonly shortcut?: boolean; readonly shift?: boolean; readonly ctrl?: boolean; readonly meta?: boolean } = {},
  ): GridKeyCommand | null {
    const shortcut = modifiers.shortcut === true;
    const command = resolveGridKey(
      {
        key,
        shiftKey: modifiers.shift === true,
        ctrlKey: modifiers.ctrl === true || (shortcut && this.platform === "other"),
        metaKey: modifiers.meta === true || (shortcut && this.platform === "mac"),
        altKey: false,
      },
      { platform: this.platform },
    );
    if (command !== null) {
      this.run(command);
    }
    return command;
  }

  /** The value people see in a cell. */
  public value(rowId: string, columnId: string): GridCellValue {
    return gridCellValue(this.document.model, rowId, columnId);
  }

  /** The active cell's indices. */
  public active(): [number, number] | null {
    return this.selection === null ? null : [this.selection.active.rowIndex, this.selection.active.columnIndex];
  }

  /** Sends what the document says to send, as a server would receive it. */
  private apply(result: GridDocumentResult | null): void {
    if (result !== null && result.ok) {
      this.document = result.document;
      if (result.commit !== null) {
        this.sent.push(result.commit.id);
      }
    }
  }

  /** A transaction id. */
  private id(): string {
    this.serial += 1;
    return `t${String(this.serial)}`;
  }

  /** Runs one transaction of commands. */
  private execute(commands: readonly GridCommand[]): void {
    this.apply(executeGridTransaction(this.document, { id: this.id(), origin: "edit", commands }, {}));
  }

  /** What a key's command does to the sheet. */
  private run(command: GridKeyCommand): void {
    if (this.editor.status !== "idle") {
      this.runInEditor(command);
      return;
    }
    const navigated = navigateGridSelection(this.selection, this.layout, command, { pageRows: 20 });
    if (navigated.handled) {
      this.selection = navigated.selection;
      return;
    }
    const selection = this.selection;
    if (selection === null) {
      return;
    }
    const block = gridRangeBlock(activeGridRange(selection), this.layout);
    if (command.type === "copy" || command.type === "cut") {
      const copied = copyGridSelection(selection, this.layout, (rowId, columnId) => String(this.value(rowId, columnId) ?? ""));
      this.clipboard = copied.ok ? copied.grid : this.clipboard;
      if (command.type === "cut") {
        this.execute([gridClearCommand(block)]);
      }
    } else if (command.type === "paste") {
      const preview = previewGridPaste({
        grid: this.clipboard,
        layout: this.layout,
        target: gridPasteTarget(selection, this.layout),
        value: (rowId, columnId) => this.value(rowId, columnId),
        validator,
      });
      const paste = gridPasteCommand(preview);
      if (paste !== null) {
        this.execute([paste]);
      }
    } else if (command.type === "clear") {
      this.execute([gridClearCommand(block)]);
    } else if (command.type === "undo") {
      this.apply(undoGridDocument(this.document, {}, this.id()));
    } else if (command.type === "redo") {
      this.apply(redoGridDocument(this.document, {}, this.id()));
    } else if (command.type === "fill") {
      const [first, ...rest] = command.direction === "down" ? block.rowIds : block.columnIds;
      if (first !== undefined && rest.length > 0) {
        const source =
          command.direction === "down"
            ? { rowIds: [first], columnIds: block.columnIds }
            : { rowIds: block.rowIds, columnIds: [first] };
        const target =
          command.direction === "down" ? { rowIds: rest, columnIds: block.columnIds } : { rowIds: block.rowIds, columnIds: rest };
        this.execute([{ type: "fill-range", direction: command.direction, mode: "copy", source, target }]);
      }
    } else if (command.type === "edit" || command.type === "type") {
      const { rowId, columnId } = selection.active;
      this.editor = beginGridEdit(
        { rowId, columnId },
        String(this.value(rowId, columnId) ?? ""),
        command.type === "type" ? command.text : undefined,
      );
    }
  }

  /** What a key does while the editor is open: type, commit with Enter (and move down), cancel with Escape. */
  private runInEditor(command: GridKeyCommand): void {
    const editor = this.editor;
    if (editor.status === "idle") {
      return;
    }
    if (command.type === "type") {
      this.editor = updateGridEditDraft(editor, `${editor.draft}${command.text}`);
    } else if (command.type === "cancel") {
      this.editor = cancelGridEdit(editor).session;
    } else if (command.type === "advance") {
      const step = commitGridEdit(editor, check(editor.cell.columnId), this.id());
      this.editor = step.session;
      if (step.effect.kind === "save") {
        this.apply(
          executeGridTransaction(
            this.document,
            {
              id: step.effect.transactionId,
              origin: "edit",
              commands: [{ type: "set-cells", cells: [{ ...step.effect.cell, value: step.effect.value }] }],
            },
            {},
          ),
        );
        this.editor = { status: "idle" };
      }
      if (this.editor.status === "idle" && this.selection !== null) {
        this.selection = navigateGridSelection(this.selection, this.layout, command, { pageRows: 20 }).selection;
      }
    }
  }
}

/** Types text into the active cell's editor, one key per character. */
function type(sheet: Sheet, text: string): void {
  for (const character of text) {
    sheet.press(character);
  }
}

const PLATFORMS: readonly { readonly platform: GridPlatform; readonly name: string }[] = [
  { platform: "mac", name: "macOS (Cmd)" },
  { platform: "other", name: "Windows and Linux (Ctrl)" },
];

for (const { platform, name } of PLATFORMS) {
  describe(`spreadsheet interactions, ${name}`, () => {
    it("1-3: clicks a cell, extends with Shift, and drags across a range", () => {
      const sheet = new Sheet(platform, 50, "local");
      sheet.click(2, 0);
      expect(sheet.active()).toEqual([2, 0]);
      sheet.click(4, 1, true);
      sheet.press("ArrowRight", { shift: true });
      const extended = sheet.selection === null ? null : gridRangeBounds(activeGridRange(sheet.selection), sheet.layout);
      expect(extended).toEqual({ top: 2, bottom: 4, left: 0, right: 2 });
      sheet.drag([0, 0], [1, 1], [3, 2]);
      expect(sheet.selection === null ? null : gridRangeBounds(activeGridRange(sheet.selection), sheet.layout)).toEqual({
        top: 0,
        bottom: 3,
        left: 0,
        right: 2,
      });
    });

    it("4-5: copies the selection and pastes it into another range", () => {
      const sheet = new Sheet(platform, 50, "local");
      sheet.drag([0, 0], [1, 1]);
      sheet.press("c", { shortcut: true });
      expect(sheet.clipboard).toEqual([
        ["Item 1", "0"],
        ["Item 2", "1"],
      ]);
      sheet.click(10, 0);
      sheet.press("v", { shortcut: true });
      expect([
        sheet.value("r10", "name"),
        sheet.value("r10", "qty"),
        sheet.value("r11", "name"),
        sheet.value("r11", "qty"),
      ]).toEqual(["Item 1", 0, "Item 2", 1]);
    });

    it("6-9: edits several cells, commits them to the server, then undoes and redoes", () => {
      const sheet = new Sheet(platform, 50, "server");
      sheet.click(0, 1);
      type(sheet, "42");
      sheet.press("Enter");
      expect(sheet.active()).toEqual([1, 1]);
      type(sheet, "7");
      sheet.press("Enter");
      expect([sheet.value("r0", "qty"), sheet.value("r1", "qty")]).toEqual([42, 7]);
      for (const id of sheet.sent) {
        sheet.document = settleGridTransaction(sheet.document, id, gridApplied("c"), {});
      }
      expect(gridCellValue(sheet.document.base, "r1", "qty")).toBe(7);

      sheet.press("z", { shortcut: true });
      expect(sheet.value("r1", "qty")).toBe(1);
      const compensation = sheet.sent.at(-1) ?? "";
      sheet.document = settleGridTransaction(sheet.document, compensation, gridApplied("c"), {});
      if (platform === "mac") {
        sheet.press("z", { shortcut: true, shift: true });
      } else {
        sheet.press("y", { shortcut: true });
      }
      expect(sheet.value("r1", "qty")).toBe(7);
    });

    it("10-11: refuses an invalid edit, then recovers by typing a valid one, and recovers from a server rejection", () => {
      const sheet = new Sheet(platform, 50, "server");
      sheet.click(3, 1);
      type(sheet, "abc");
      sheet.press("Enter");
      expect(sheet.editor).toMatchObject({ status: "invalid", message: "Enter a whole number" });
      expect(sheet.value("r3", "qty")).toBe(3);
      sheet.editor = updateGridEditDraft(sheet.editor, "");
      type(sheet, "8");
      sheet.press("Enter");
      expect(sheet.value("r3", "qty")).toBe(8);

      const sent = sheet.sent.at(-1) ?? "";
      sheet.document = settleGridTransaction(sheet.document, sent, gridRejected("c", "Locked"), {});
      expect(sheet.value("r3", "qty")).toBe(3);
      const retried = retryGridIssue(sheet.document, sent, {}, "again");
      expect(retried?.ok ? gridCellValue(retried.document.model, "r3", "qty") : null).toBe(8);
    });

    it("12: navigates across virtualised rows by index, never the DOM", () => {
      const sheet = new Sheet(platform, 100_000, "local");
      sheet.click(0, 0);
      sheet.press("PageDown");
      expect(sheet.active()).toEqual([20, 0]);
      sheet.press("End", { shortcut: true });
      expect(sheet.active()).toEqual([99_999, 2]);
      sheet.press("ArrowUp", { shortcut: true });
      expect(sheet.active()).toEqual([0, 2]);
      sheet.press("Home", { shortcut: true, shift: true });
      sheet.press("End", { shortcut: true, shift: true });
      expect(sheet.selection === null ? null : gridRangeBlock(activeGridRange(sheet.selection), sheet.layout).rowIds.length).toBe(
        100_000,
      );
    });

    it("13: navigates across pinned columns", () => {
      const sheet = new Sheet(platform, 50, "local", { start: 1, end: 1 });
      sheet.click(0, 0);
      const regions: string[] = [gridColumnRegion(sheet.layout, 0)];
      for (const key of ["ArrowRight", "ArrowRight", "ArrowRight"]) {
        sheet.press(key);
        regions.push(gridColumnRegion(sheet.layout, sheet.selection?.active.columnIndex ?? 0));
      }
      expect(regions).toEqual(["start", "center", "end", "end"]);
      sheet.press("Home");
      expect(sheet.active()).toEqual([0, 0]);
      sheet.press("Tab");
      sheet.press("Tab");
      sheet.press("Tab");
      expect(sheet.active()).toEqual([1, 0]);
    });

    it("14: pastes invalid data, writing only the valid cells and listing the rest", () => {
      const sheet = new Sheet(platform, 50, "local");
      sheet.clipboard = [["9", "x"]];
      sheet.click(5, 1);
      const preview = previewGridPaste({
        grid: sheet.clipboard,
        layout: sheet.layout,
        target: { top: 5, bottom: 5, left: 1, right: 1 },
        value: (rowId, columnId) => sheet.value(rowId, columnId),
        validator,
      });
      expect(preview.ok ? preview.failures.map((failure) => [failure.columnId, failure.text, failure.reason]) : null).toEqual([
        ["price", "x", "invalid"],
      ]);
      expect(gridPasteCommand(preview, "all-or-nothing")).toBeNull();
      sheet.press("v", { shortcut: true });
      expect([sheet.value("r5", "qty"), sheet.value("r5", "price")]).toEqual([9, null]);
    });

    it("15: cancels an editing session, leaving the cell as it was", () => {
      const sheet = new Sheet(platform, 50, "local");
      sheet.click(1, 0);
      sheet.press("F2");
      type(sheet, " changed");
      expect(sheet.editor).toMatchObject({ status: "editing", draft: "Item 2 changed" });
      sheet.press("Escape");
      expect(sheet.editor).toEqual({ status: "idle" });
      expect(sheet.value("r1", "name")).toBe("Item 2");
      expect(sheet.document.history.past).toEqual([]);
    });

    it("fills down and right, clears and cuts with the keyboard", () => {
      const sheet = new Sheet(platform, 50, "local");
      sheet.drag([0, 1], [2, 1]);
      sheet.press("d", { shortcut: true });
      expect([sheet.value("r1", "qty"), sheet.value("r2", "qty")]).toEqual([0, 0]);
      sheet.drag([3, 0], [3, 1]);
      sheet.press("r", { shortcut: true });
      expect(sheet.value("r3", "qty")).toBe("Item 4");
      sheet.click(4, 0);
      sheet.press("Delete");
      expect(sheet.value("r4", "name")).toBeNull();
      sheet.click(5, 0);
      sheet.press("x", { shortcut: true });
      expect([sheet.clipboard, sheet.value("r5", "name")]).toEqual([[["Item 6"]], null]);
    });
  });
}

describe("the shortcut modifier belongs to its platform", () => {
  it("does not copy with Ctrl+C on a Mac", () => {
    const sheet = new Sheet("mac", 50, "local");
    sheet.click(0, 0);
    expect(sheet.press("c", { ctrl: true })).toBeNull();
    expect(sheet.clipboard).toEqual([]);
  });

  it("does not copy with the Windows key elsewhere", () => {
    const sheet = new Sheet("other", 50, "local");
    sheet.click(0, 0);
    expect(sheet.press("c", { meta: true })).toBeNull();
    expect(sheet.clipboard).toEqual([]);
  });
});
