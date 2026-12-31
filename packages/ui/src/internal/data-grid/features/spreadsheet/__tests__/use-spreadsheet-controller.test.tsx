// The controller as an application service, without the view: the guards the view never reaches (an empty sheet, a
// call with nothing to act on), a refused command, and an undo of a change the server cannot take back.
import {
  createGridIntrospection,
  createSpreadsheetWorkbook,
  gridApplied,
  resolveGridFeatures,
  staticGridPlatform,
  workbookColumn,
  type GridCommandPort,
  type GridTransactionCommand,
  type SpreadsheetWorkbook,
  type SpreadsheetSheetInput,
} from "@repo/ui-kit-logic";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { useGridState } from "../../../use-grid-state";
import { rangeSelection, spreadsheetCapabilities, spreadsheetPreset, type SpreadsheetFeature } from "../spreadsheet-features";
import { DEFAULT_SPREADSHEET_LABELS } from "../spreadsheet-labels";
import { useSpreadsheetController, type SpreadsheetController, type SpreadsheetState } from "../use-spreadsheet-controller";

const KEY = { key: "c", code: "KeyC", shiftKey: false, ctrlKey: true, metaKey: false, altKey: false };

/** A sheet of two columns and the given rows. */
function sheetOf(rowIds: readonly string[], mode: "local" | "server" = "local"): SpreadsheetSheetInput {
  return {
    id: "s",
    name: "S",
    mode,
    columns: [workbookColumn("a"), workbookColumn("b")],
    rows: rowIds.map((rowId) => ({ rowId, values: [{ columnId: "a", value: rowId }] })),
  };
}

/** The controller over a workbook, with the preset's features unless others are given. */
function controllerOf(
  workbook: SpreadsheetWorkbook,
  features: readonly SpreadsheetFeature[] = spreadsheetPreset(),
  commandPort?: GridCommandPort<GridTransactionCommand>,
): { readonly current: () => SpreadsheetController } {
  let id = 0;
  const capabilities = spreadsheetCapabilities(features, createGridIntrospection(resolveGridFeatures(features)));
  const { result } = renderHook(() => {
    const state = useGridState<SpreadsheetState>({
      keys: ["selection", "activeSheet"],
      initialState: { selection: null, activeSheet: "s" },
    });
    return useSpreadsheetController({
      workbook,
      capabilities,
      labels: DEFAULT_SPREADSHEET_LABELS,
      state,
      platform: staticGridPlatform("other"),
      ids: {
        next: (): string => {
          id += 1;
          return `x${id}`;
        },
      },
      clipboard: { readText: async () => ({ ok: true, value: "" }), writeText: async () => ({ ok: true, value: null }) },
      commandPort,
      onTransaction: undefined,
      direction: "ltr",
      pinned: () => ({ start: 0, end: 0 }),
    });
  });
  return { current: () => result.current };
}

describe("the controller on an empty sheet", () => {
  it("does nothing for every intent that needs a cell", () => {
    const workbook = createSpreadsheetWorkbook({ sheets: [sheetOf([])] });
    const controller = controllerOf(workbook);
    act(() => {
      const c = controller.current();
      c.selectRows(0, false);
      c.selectColumns(0, true);
      c.selectAll();
      c.selectBounds({ top: 0, bottom: 0, left: 0, right: 0 });
      c.beginEdit("x", "cell");
      c.commitEdit(null);
      c.commitAll();
      c.cancelEdit();
      c.clear();
      c.fill("down");
      c.setFormat(null);
      c.pasteText("x");
      c.confirmPaste();
      c.endFillPreview();
      expect(c.copyText(false)).toBeNull();
      expect(c.previewFill(0, 0)).toBeNull();
      c.applyFill({
        direction: "down",
        target: { top: 0, bottom: 0, left: 0, right: 0 },
        command: { type: "delete-rows", rowIds: [] },
      });
      expect(c.runKey({ ...KEY, key: "ArrowDown", ctrlKey: false }, 10)).toBe(false);
      expect(c.goTo("A1")).toBe(false);
    });
    expect(controller.current().selection).toBeNull();
    expect(workbook.version).toBe(0);
  });
});

describe("the controller's keys and guards", () => {
  it("leaves the browser's copy, cut and paste, and Ctrl+Enter outside an editor, to the browser", () => {
    const controller = controllerOf(createSpreadsheetWorkbook({ sheets: [sheetOf(["r1", "r2"])] }));
    for (const key of ["c", "x", "v", "Enter"]) {
      expect(controller.current().runKey({ ...KEY, key }, 10)).toBe(false);
    }
    act(() => controller.current().commitAll());
    expect(controller.current().edit.session.status).toBe("idle");
  });

  it("ignores formats and fills without their features, and keeps one cell without ranges", () => {
    const workbook = createSpreadsheetWorkbook({ sheets: [sheetOf(["r1", "r2"])] });
    const controller = controllerOf(workbook, [rangeSelection()].slice(1));
    act(() => controller.current().setFormat(null));
    act(() => controller.current().fill("down"));
    act(() => controller.current().undo());
    act(() => controller.current().selectBounds({ top: 0, bottom: 1, left: 0, right: 1 }));
    expect(controller.current().selection?.ranges).toHaveLength(1);
    expect(controller.current().runKey({ ...KEY, key: "Delete", ctrlKey: false }, 10)).toBe(false);
    expect(workbook.version).toBe(0);
  });

  it("removes a sheet that is not shown without switching", () => {
    const workbook = createSpreadsheetWorkbook({ sheets: [sheetOf(["r1"]), { ...sheetOf(["r1"]), id: "t", name: "T" }] });
    const controller = controllerOf(workbook);
    act(() => controller.current().removeSheet("t"));
    expect(controller.current().sheet.id).toBe("s");
    expect(controller.current().message).toBe("Removed T.");
  });

  it("refuses a command whose rows went away, and keeps the editor open as not saved", () => {
    const workbook = createSpreadsheetWorkbook({ sheets: [sheetOf(["r1", "r2"])] });
    const controller = controllerOf(workbook);
    act(() => controller.current().beginEdit("new", "bar"));
    act(() => {
      workbook.replaceRows("s", [{ rowId: "r2", values: [] }]);
      controller.current().commitEdit(null);
    });
    expect(controller.current().edit.session.status).toBe("failed");
    act(() => {
      workbook.replaceRows("s", []);
      controller.current().clear();
    });
    expect(workbook.version).toBe(2);
  });

  it("confirms nothing when no paste is shown, and retries nothing for an unknown issue", () => {
    const workbook = createSpreadsheetWorkbook({ sheets: [sheetOf(["r1"])] });
    const controller = controllerOf(workbook);
    act(() => {
      controller.current().confirmPaste();
      controller.current().retry("ghost");
    });
    expect(workbook.version).toBe(0);
  });

  it("says that an irreversible change cannot be undone", () => {
    const workbook = createSpreadsheetWorkbook({ sheets: [sheetOf(["r1"], "server")] });
    const port: GridCommandPort<GridTransactionCommand> = { execute: async (command) => gridApplied(command.commandId) };
    const controller = controllerOf(workbook, spreadsheetPreset(), port);
    act(() => {
      workbook.execute("s", {
        id: "sent",
        origin: "bulk-action",
        irreversible: true,
        commands: [{ type: "set-cells", cells: [{ rowId: "r1", columnId: "b", value: 1 }] }],
      });
      workbook.settle("s", "sent", gridApplied("sent"));
    });
    act(() => controller.current().undo());
    expect(controller.current().message).toBe(DEFAULT_SPREADSHEET_LABELS.cannotUndo);
  });
});
