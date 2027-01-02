"use client";

// The Spreadsheet's application layer on the web (spec §5.7). The domain decides and the adapters translate: pointer,
// keyboard and clipboard events arrive here as intents (select this cell, run this key command, paste this text), are
// turned into the workbook's commands and queries, and come back as state the view draws. Nothing here knows the DOM,
// so the view's adapters stay thin.

import {
  activeGridRange,
  addGridRange,
  advanceGridActiveCell,
  beginGridEdit,
  cancelGridEdit,
  checkWorkbookCell,
  commitGridEdit,
  commitGridTransaction,
  copyGridSelection,
  createGridSelectionLayout,
  extendGridSelection,
  gridCellAt,
  gridClearCommand,
  gridFillDrag,
  gridPasteCommand,
  gridPasteTarget,
  gridRangeBlock,
  gridRangeBounds,
  gridSelectionFillCommand,
  idleGridEdit,
  itemAt,
  mapValue,
  navigateGridSelection,
  parseTsvClipboard,
  previewGridPaste,
  reconcileGridSelection,
  resolveGridEditValidation,
  resolveGridKey,
  selectAllGridCells,
  selectGridCell,
  selectGridColumns,
  selectGridRows,
  settleGridEdit,
  updateGridEditDraft,
  workbookCellAddress,
  workbookEditCheck,
  workbookMultiEdit,
  workbookPasteValidator,
  workbookRangeAddress,
  workbookReadOnlyColumnOf,
  workbookValidationInput,
  workbookWritableBlock,
  writeTsvClipboard,
  type ColumnFormat,
  type GridAdvanceDirection,
  type GridCellRef,
  type GridCellSelection,
  type GridClipboard,
  type GridCommand,
  type GridCommandPort,
  type GridDocument,
  type GridEditSession,
  type GridEditStep,
  type GridFillDirection,
  type GridFillDrag,
  type GridIdGenerator,
  type GridKeyCommand,
  type GridKeyInput,
  type GridPastePreview,
  type GridPlatformPort,
  type GridRangeBounds,
  type GridSelectionLayout,
  type GridTransaction,
  type GridTransactionCommand,
  type GridTransactionOrigin,
  type SpreadsheetWorkbook,
  type WorkbookPasteOrigin,
  type WorkbookRefusal,
  type WorkbookResult,
  type SpreadsheetSheet,
  type WorkbookColumn,
  type WorkbookStructureResult,
} from "@repo/ui-kit-logic";
import * as React from "react";

import type { GridStateHandle } from "../../use-grid-state";
import type { SpreadsheetCapabilities } from "./spreadsheet-features";
import type { SpreadsheetLabels } from "./spreadsheet-labels";

/** The Spreadsheet's controllable state: the selection on the active sheet, and which sheet is active. */
export interface SpreadsheetState {
  /** `null` stands for the first cell. */
  readonly selection: GridCellSelection | null;
  readonly activeSheet: string;
}

/** A change the Spreadsheet made, for the consumer: the transaction and the sheet's document after it. */
export interface SpreadsheetTransactionEvent {
  readonly sheetId: string;
  readonly kind: "change" | "undo" | "redo" | "retry";
  /** The transaction applied. A local undo or redo applies the document's own inverse, so it is `null` there. */
  readonly transaction: GridTransaction | null;
  readonly document: GridDocument;
}

/** Where the editor is open: in the cell, or in the formula bar. */
export type SpreadsheetEditTarget = "cell" | "bar";

/** The open editor. */
export interface SpreadsheetEdit {
  readonly session: GridEditSession;
  readonly target: SpreadsheetEditTarget;
}

/** A paste shown before it is made. */
export interface SpreadsheetPasteReview {
  readonly preview: Extract<GridPastePreview, { readonly ok: true }>;
}

/** What the controller needs. */
export interface SpreadsheetControllerOptions {
  readonly workbook: SpreadsheetWorkbook;
  readonly capabilities: SpreadsheetCapabilities;
  readonly labels: SpreadsheetLabels;
  readonly state: GridStateHandle<SpreadsheetState>;
  readonly platform: GridPlatformPort;
  readonly ids: GridIdGenerator;
  readonly clipboard: GridClipboard;
  readonly commandPort: GridCommandPort<GridTransactionCommand> | undefined;
  readonly onTransaction: ((event: SpreadsheetTransactionEvent) => void) | undefined;
  readonly direction: "ltr" | "rtl";
  /** Pinned columns of each sheet, by sheet id. */
  readonly pinned: (sheetId: string) => { readonly start: number; readonly end: number };
}

/** What the view draws and the intents it may send. */
export interface SpreadsheetController {
  readonly sheet: SpreadsheetSheet;
  readonly layout: GridSelectionLayout;
  readonly selection: GridCellSelection | null;
  readonly edit: SpreadsheetEdit;
  readonly review: SpreadsheetPasteReview | null;
  readonly copied: GridRangeBounds | null;
  readonly fillPreview: GridRangeBounds | null;
  readonly message: string;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly select: (rowIndex: number, columnIndex: number, how: "replace" | "extend" | "add") => void;
  readonly selectRows: (rowIndex: number, extend: boolean) => void;
  readonly selectColumns: (columnIndex: number, extend: boolean) => void;
  readonly selectAll: () => void;
  readonly selectBounds: (bounds: GridRangeBounds) => void;
  readonly runKey: (input: GridKeyInput, pageRows: number) => boolean;
  readonly beginEdit: (seed: string | undefined, target: SpreadsheetEditTarget) => void;
  readonly changeDraft: (text: string) => void;
  readonly commitEdit: (move: GridAdvanceDirection | null) => void;
  readonly commitAll: () => void;
  readonly cancelEdit: () => void;
  readonly copyText: (cut: boolean) => string | null;
  readonly pasteText: (text: string) => void;
  readonly copyToClipboard: (cut: boolean) => Promise<void>;
  readonly pasteFromClipboard: () => Promise<void>;
  readonly confirmPaste: () => void;
  readonly cancelPaste: () => void;
  readonly clear: () => void;
  readonly fill: (direction: GridFillDirection) => void;
  readonly previewFill: (rowIndex: number, columnIndex: number) => GridFillDrag | null;
  readonly applyFill: (drag: GridFillDrag) => void;
  readonly endFillPreview: () => void;
  readonly undo: () => void;
  readonly redo: () => void;
  readonly retry: (issueId: string) => void;
  readonly keepTheirs: (issueId: string) => void;
  readonly dismiss: (issueId: string) => void;
  readonly switchSheet: (sheetId: string) => void;
  readonly addSheet: () => void;
  readonly renameSheet: (sheetId: string, name: string) => boolean;
  readonly removeSheet: (sheetId: string) => void;
  readonly setFormat: (format: ColumnFormat | null) => void;
  readonly goTo: (text: string) => boolean;
  readonly announce: (message: string) => void;
}

/** A check's refusal. */
interface GridEditRefusal {
  readonly ok: false;
  readonly message: string;
}

const IDLE: SpreadsheetEdit = { session: idleGridEdit(), target: "cell" };

/**
 * Whether Tab or Shift+Tab left a single active cell where it was, at the grid's edge. The key is then not the grid's,
 * so the browser moves focus on: the grid is one tab stop and never a keyboard trap (WCAG 2.1.2). Inside a range Tab
 * cycles, as in Excel, and an arrow collapses the range.
 */
export function tabbedPastEdge(
  before: GridCellSelection | null,
  after: GridCellSelection | null,
  direction: GridAdvanceDirection,
): boolean {
  if (direction !== "next-column" && direction !== "previous-column") return false;
  if (before === null || after === null) return false;
  return before.active.rowIndex === after.active.rowIndex && before.active.columnIndex === after.active.columnIndex;
}

/** A sheet's selection layout. */
function sheetLayout(
  rowIds: readonly string[],
  columns: readonly WorkbookColumn[],
  counts: { readonly start: number; readonly end: number },
): GridSelectionLayout {
  return createGridSelectionLayout({
    rowIds,
    columnIds: columns.map((column) => column.id),
    pinnedStartColumnCount: counts.start,
    pinnedEndColumnCount: counts.end,
  });
}

/** The selection of a sheet's first cell, or `null` for a sheet with none. */
function firstCell(layout: GridSelectionLayout): GridCellSelection | null {
  const cell = gridCellAt(layout, 0, 0);
  return cell === null ? null : selectGridCell(cell);
}

/** The cell at a position the view drew, so inside the layout. */
function cellRef(layout: GridSelectionLayout, rowIndex: number, columnIndex: number): GridCellRef {
  return {
    rowId: itemAt(layout.rowIds, rowIndex, ""),
    columnId: itemAt(layout.columnIds, columnIndex, ""),
    rowIndex,
    columnIndex,
  };
}

/** The selection from one corner of a rectangle to the other, or `null` when the rectangle is off the sheet. */
function boundsSelection(layout: GridSelectionLayout, bounds: GridRangeBounds): GridCellSelection | null {
  const anchor = cellRef(layout, bounds.top, bounds.left);
  const focus = cellRef(layout, bounds.bottom, bounds.right);
  return reconcileGridSelection({ ranges: [{ kind: "cells", anchor, focus }], active: anchor }, layout);
}

/** The number of cells in a rectangle. */
function areaOf(bounds: GridRangeBounds): number {
  return (bounds.bottom - bounds.top + 1) * (bounds.right - bounds.left + 1);
}

/** A navigation command without Shift, for a Spreadsheet without ranges. */
function withoutExtend(command: GridKeyCommand): GridKeyCommand {
  return command.type === "move" || command.type === "page" ? { ...command, extend: false } : command;
}

/** How a structure refusal reads. */
function structureMessage(labels: SpreadsheetLabels, result: Extract<WorkbookStructureResult, { ok: false }>): string {
  switch (result.reason) {
    case "duplicate-name":
      return labels.sheetNameTaken;
    case "last-sheet":
      return labels.lastSheet;
    case "pending":
      return labels.sheetPending;
    default:
      return labels.sheetNameInvalid;
  }
}

/** How an undo or redo refusal reads. */
function historyMessage(labels: SpreadsheetLabels, refusal: WorkbookRefusal): string {
  const words: Readonly<Record<WorkbookRefusal["reason"], string>> = {
    pending: labels.waitForSave,
    irreversible: labels.cannotUndo,
    "nothing-to-redo": labels.nothingToRedo,
    "nothing-to-undo": labels.nothingToUndo,
    refused: labels.nothingToUndo,
    "unknown-sheet": labels.nothingToUndo,
    "unknown-issue": labels.nothingToUndo,
  };
  return words[refusal.reason];
}

/** The Spreadsheet's controller over one workbook. */
export function useSpreadsheetController(options: SpreadsheetControllerOptions): SpreadsheetController {
  const { workbook, capabilities, labels, state, platform, ids, clipboard, commandPort, onTransaction, direction, pinned } =
    options;
  const sheet = workbook.sheetOrFirst(state.state.activeSheet);
  const sheetId = sheet.id;
  const { rowIds } = sheet.document.model;
  const { columns } = sheet;
  const layout = React.useMemo(
    (): GridSelectionLayout => sheetLayout(rowIds, columns, pinned(sheetId)),
    [rowIds, columns, pinned, sheetId],
  );
  const stored = state.state.selection;
  const selection = (stored === null ? null : reconcileGridSelection(stored, layout)) ?? firstCell(layout);

  const [edit, setEditState] = React.useState<SpreadsheetEdit>(IDLE);
  const editRef = React.useRef<SpreadsheetEdit>(IDLE);
  const [review, setReview] = React.useState<SpreadsheetPasteReview | null>(null);
  const [copied, setCopied] = React.useState<{ readonly sheetId: string; readonly bounds: GridRangeBounds } | null>(null);
  // What the last copy put on the clipboard (`text`, guarded), and the same cells unguarded (`raw`): a paste of that
  // text back into the sheet reads `raw`, so the guard never changes a value that stays in the sheet.
  const copyRef = React.useRef<{
    readonly text: string;
    readonly raw: string;
    readonly origin: Omit<WorkbookPasteOrigin, "target">;
  } | null>(null);
  const [fillPreview, setFillPreview] = React.useState<GridRangeBounds | null>(null);
  const [message, setMessage] = React.useState("");
  const validationRef = React.useRef<AbortController | null>(null);
  const moveRef = React.useRef<GridAdvanceDirection | null>(null);
  const aliveRef = React.useRef<AbortController>(new AbortController());

  React.useEffect((): (() => void) => {
    const alive = new AbortController();
    aliveRef.current = alive;
    return (): void => {
      alive.abort();
      validationRef.current?.abort();
    };
  }, []);

  const setEdit = (next: SpreadsheetEdit): void => {
    editRef.current = next;
    setEditState(next);
  };

  const announce = (text: string): void => setMessage(text);

  const setSelection = (next: GridCellSelection | null): void => {
    state.update("selection", capabilities.ranges || next === null ? next : selectGridCell(next.active), "user");
  };

  const send = (targetSheet: string, commit: GridTransaction | null): void => {
    if (commit === null || commandPort === undefined) {
      return;
    }
    const { signal } = aliveRef.current;
    // What the commit did to the sheet, as the document worked it out: a server that keeps rows saves these.
    const changes = workbook
      .sheetOrFirst(targetSheet)
      .document.pending.find(({ transaction }) => transaction.id === commit.id)?.changes;
    void commitGridTransaction(commandPort, commit, { signal }, changes).then((result): void => {
      workbook.settle(targetSheet, commit.id, result);
    });
  };

  const report = (
    targetSheet: string,
    kind: SpreadsheetTransactionEvent["kind"],
    transaction: GridTransaction | null,
    result: WorkbookResult,
  ): void => {
    if (!result.ok) {
      return;
    }
    const { document } = workbook.sheetOrFirst(targetSheet);
    onTransaction?.({ sheetId: targetSheet, kind, transaction: transaction ?? result.commit, document });
    send(targetSheet, result.commit);
  };

  const run = (origin: GridTransactionOrigin, commands: readonly GridCommand[], id: string = ids.next()): WorkbookResult => {
    const transaction: GridTransaction = { id, origin, commands };
    const result = workbook.execute(sheetId, transaction);
    report(sheetId, "change", transaction, result);
    return result;
  };

  const select = (rowIndex: number, columnIndex: number, requested: "replace" | "extend" | "add"): void => {
    const cell = cellRef(layout, rowIndex, columnIndex);
    const how = capabilities.ranges ? requested : "replace";
    if (how === "extend" && selection !== null) {
      setSelection(extendGridSelection(selection, layout, cell));
    } else if (how === "add" && selection !== null) {
      setSelection(addGridRange(selection, cell));
    } else {
      setSelection(selectGridCell(cell));
    }
  };

  const lineSelect = (
    pick: (anchor: GridCellRef, focus: GridCellRef) => GridCellSelection,
    rowIndex: number | null,
    columnIndex: number | null,
    extend: boolean,
  ): void => {
    if (selection === null || !capabilities.ranges) {
      return;
    }
    const focus = cellRef(layout, rowIndex ?? selection.active.rowIndex, columnIndex ?? selection.active.columnIndex);
    setSelection(pick(extend ? activeGridRange(selection).anchor : focus, focus));
  };

  const selectRows = (rowIndex: number, extend: boolean): void => lineSelect(selectGridRows, rowIndex, null, extend);

  const selectColumns = (columnIndex: number, extend: boolean): void => lineSelect(selectGridColumns, null, columnIndex, extend);

  const selectAll = (): void => {
    if (capabilities.ranges) {
      setSelection(selectAllGridCells(layout, selection?.active ?? null));
    }
  };

  const selectBounds = (bounds: GridRangeBounds): void => setSelection(boundsSelection(layout, bounds));

  const close = (): void => {
    validationRef.current?.abort();
    setEdit(IDLE);
  };

  const finish = (move: GridAdvanceDirection | null): void => {
    close();
    if (move !== null && selection !== null) {
      setSelection(advanceGridActiveCell(selection, layout, move));
    }
  };

  const words = labels.refusal;
  const validator = capabilities.validation?.validator;

  const apply = (step: GridEditStep): void => {
    const { session, effect } = step;
    if (effect.kind === "unchanged") {
      finish(moveRef.current);
      return;
    }
    if (effect.kind === "save") {
      const cell = { rowId: effect.cell.rowId, columnId: effect.cell.columnId, value: effect.value };
      const result = run("edit", [{ type: "set-cells", cells: [cell] }], effect.transactionId);
      if (result.ok) {
        const rowIndex = mapValue(layout.rowIndexById, cell.rowId, 0);
        announce(labels.edited(workbookCellAddress(rowIndex, mapValue(layout.columnIndexById, cell.columnId, 0))));
        finish(moveRef.current);
      } else {
        setEdit({
          session: settleGridEdit(session, effect.transactionId, { saved: false, message: labels.saveFailed }),
          target: editRef.current.target,
        });
      }
      return;
    }
    setEdit({ session, target: editRef.current.target });
    if (session.status === "invalid") {
      announce(session.message);
    }
    if (effect.kind === "validate" && validator?.validateAsync !== undefined) {
      const controller = new AbortController();
      validationRef.current?.abort();
      validationRef.current = controller;
      const input = workbookValidationInput(workbook, sheetId, effect.cell, effect.draft);
      void validator
        .validateAsync(input, { signal: controller.signal })
        .then(
          (answer) => (answer.ok ? checkWorkbookCell(workbook, sheetId, effect.cell, effect.draft, words, validator) : answer),
          (): GridEditRefusal => ({ ok: false, message: labels.checkFailed }),
        )
        .then((answer): void => {
          if (!controller.signal.aborted) {
            apply(resolveGridEditValidation(editRef.current.session, effect.transactionId, answer));
          }
        });
    }
  };

  const beginEdit = (seed: string | undefined, target: SpreadsheetEditTarget): void => {
    if (!capabilities.editing || selection === null || editRef.current.session.status !== "idle") {
      return;
    }
    const { active } = selection;
    const readOnly = workbookReadOnlyColumnOf(workbook, sheetId, {
      type: "set-cells",
      cells: [{ rowId: active.rowId, columnId: active.columnId, value: null }],
    });
    if (readOnly !== null) {
      announce(words("read-only", readOnly));
      return;
    }
    const initial = workbook.editText(sheetId, active.rowId, active.columnId);
    setEdit({ session: beginGridEdit({ rowId: active.rowId, columnId: active.columnId }, initial, seed), target });
  };

  const changeDraft = (text: string): void => {
    setEdit({ session: updateGridEditDraft(editRef.current.session, text), target: editRef.current.target });
  };

  const commitEdit = (move: GridAdvanceDirection | null): void => {
    const { session } = editRef.current;
    if (session.status === "idle") {
      return;
    }
    moveRef.current = move;
    const check = workbookEditCheck(workbook, sheetId, session.cell, words, validator);
    apply(commitGridEdit(session, check, ids.next()));
  };

  const commitAll = (): void => {
    const { session, target } = editRef.current;
    if (selection === null || (session.status !== "editing" && session.status !== "invalid")) {
      return;
    }
    const multi = workbookMultiEdit(workbook, sheetId, selection, layout, session.draft, words, validator);
    if (!multi.ok) {
      const text = labels.multiEditRefused(multi.failures.map((failure) => failure.message));
      setEdit({ session: { ...session, status: "invalid", message: text }, target });
      announce(text);
      return;
    }
    run("edit", [multi.command]);
    close();
    announce(labels.edited(workbookRangeAddress(gridRangeBounds(activeGridRange(selection), layout))));
  };

  const cancelEdit = (): void => {
    const { session } = cancelGridEdit(editRef.current.session);
    validationRef.current?.abort();
    setEdit({ session, target: editRef.current.target });
  };

  const copyText = (cut: boolean): string | null => {
    if (capabilities.clipboard === null || selection === null) {
      return null;
    }
    const result = copyGridSelection(selection, layout, (rowId, columnId) => workbook.editText(sheetId, rowId, columnId));
    if (!result.ok) {
      announce(labels.multipleRanges);
      return null;
    }
    const bounds = gridRangeBounds(activeGridRange(selection), layout);
    const raw = writeTsvClipboard(result.grid);
    const range = result.block;
    const text = writeTsvClipboard(
      range.rowIds.map((rowId) => range.columnIds.map((columnId) => workbook.clipboardText(sheetId, rowId, columnId))),
    );
    copyRef.current = {
      text,
      raw,
      origin: {
        rowIndex: bounds.top,
        columnIndex: bounds.left,
        height: bounds.bottom - bounds.top + 1,
        width: bounds.right - bounds.left + 1,
      },
    };
    if (cut && capabilities.editing) {
      const block = workbookWritableBlock(workbook, sheetId, result.block);
      if (block.columnIds.length > 0) {
        run("clear", [gridClearCommand(block)]);
      }
      setCopied(null);
    } else {
      setCopied({ sheetId, bounds });
    }
    return text;
  };

  const pastePreview = (preview: Extract<GridPastePreview, { readonly ok: true }>): void => {
    const policy = capabilities.clipboard?.pastePolicy ?? "valid-cells";
    const command = gridPasteCommand(preview, policy);
    if (command !== null) {
      run("paste", [command]);
    }
    selectBounds(preview.bounds);
    announce(labels.pasted(command === null ? 0 : preview.changes.length));
  };

  const pasteText = (text: string): void => {
    if (capabilities.clipboard === null || !capabilities.editing || selection === null) {
      return;
    }
    const target = gridPasteTarget(selection, layout);
    const copy = copyRef.current;
    const own = copy?.text === text ? copy : undefined;
    const origin = own === undefined ? undefined : { ...own.origin, target };
    const preview = previewGridPaste({
      grid: parseTsvClipboard(own?.raw ?? text).cells,
      layout,
      target,
      value: (rowId, columnId) => workbook.value(sheetId, rowId, columnId),
      validator: workbookPasteValidator(workbook, sheetId, layout, words, validator, origin),
    });
    if (!preview.ok) {
      announce(preview.reason === "too-large" ? labels.pasteTooLarge(preview.limit) : "");
      return;
    }
    const size = preview.changes.length + preview.failures.length;
    if (preview.failures.length > 0 || size > (capabilities.clipboard.confirmAbove ?? 1000)) {
      setReview({ preview });
      return;
    }
    pastePreview(preview);
  };

  const shortcut = (letter: string): string => (platform.platform() === "mac" ? `⌘${letter}` : `Ctrl+${letter}`);

  const copyToClipboard = async (cut: boolean): Promise<void> => {
    const text = copyText(cut);
    if (text === null) {
      return;
    }
    const written = await clipboard.writeText(text);
    if (!written.ok) {
      announce(labels.copyWithKeys(shortcut(cut ? "X" : "C")));
    }
  };

  const pasteFromClipboard = async (): Promise<void> => {
    const read = await clipboard.readText();
    if (read.ok) {
      pasteText(read.value);
    } else {
      announce(labels.pasteWithKeys(shortcut("V")));
    }
  };

  const confirmPaste = (): void => {
    if (review !== null) {
      pastePreview(review.preview);
    }
    setReview(null);
  };

  const cancelPaste = (): void => setReview(null);

  const clear = (): void => {
    if (!capabilities.editing || selection === null) {
      return;
    }
    const blocks = selection.ranges
      .map((range) => workbookWritableBlock(workbook, sheetId, gridRangeBlock(range, layout)))
      .filter((block) => block.columnIds.length > 0);
    const commands = blocks.map(gridClearCommand);
    if (commands.length > 0) {
      run("clear", commands);
      announce(labels.cleared(blocks.reduce((count, block) => count + block.rowIds.length * block.columnIds.length, 0)));
    }
  };

  const runFill = (command: GridCommand, selected: GridRangeBounds): void => {
    const readOnly = workbookReadOnlyColumnOf(workbook, sheetId, command);
    if (readOnly !== null) {
      announce(words("read-only", readOnly));
      return;
    }
    run("fill", [command]);
    selectBounds(selected);
    announce(labels.filled(areaOf(selected)));
  };

  const fill = (fillDirection: GridFillDirection): void => {
    if (!capabilities.fill || selection === null) {
      return;
    }
    const command = gridSelectionFillCommand(selection, layout, fillDirection);
    if (command !== null) {
      runFill(command, gridRangeBounds(activeGridRange(selection), layout));
    }
  };

  const sourceBounds = (): GridRangeBounds | null =>
    selection === null ? null : gridRangeBounds(activeGridRange(selection), layout);

  const previewFill = (rowIndex: number, columnIndex: number): GridFillDrag | null => {
    const source = sourceBounds();
    const drag = source === null ? null : gridFillDrag(source, layout, rowIndex, columnIndex);
    setFillPreview(drag?.target ?? null);
    return drag;
  };

  const applyFill = (drag: GridFillDrag): void => {
    const source = sourceBounds();
    setFillPreview(null);
    if (source !== null) {
      runFill(drag.command, {
        top: Math.min(source.top, drag.target.top),
        bottom: Math.max(source.bottom, drag.target.bottom),
        left: Math.min(source.left, drag.target.left),
        right: Math.max(source.right, drag.target.right),
      });
    }
  };

  const endFillPreview = (): void => setFillPreview(null);

  const history = (kind: "undo" | "redo"): void => {
    if (capabilities.history === null) {
      return;
    }
    const result = kind === "undo" ? workbook.undo(sheetId, ids.next()) : workbook.redo(sheetId, ids.next());
    if (!result.ok) {
      announce(historyMessage(labels, result));
      return;
    }
    report(sheetId, kind, null, result);
    announce(kind === "undo" ? labels.undone : labels.redone);
  };

  const undo = (): void => history("undo");
  const redo = (): void => history("redo");

  const retry = (issueId: string): void => {
    report(sheetId, "retry", null, workbook.retry(sheetId, issueId, ids.next()));
  };

  const keepTheirs = (issueId: string): void => {
    workbook.keepTheirs(sheetId, issueId);
  };

  const dismiss = (issueId: string): void => workbook.dismiss(sheetId, issueId);

  const switchSheet = (next: string): void => {
    if (next === sheetId) {
      return;
    }
    close();
    setCopied(null);
    state.update("activeSheet", next, "user");
    state.update("selection", null, "user");
  };

  const addSheet = (): void => {
    const added = workbook.addSheet();
    switchSheet(added.id);
    announce(labels.sheetAdded(added.name));
  };

  const renameSheet = (target: string, name: string): boolean => {
    const result = workbook.renameSheet(target, name);
    announce(result.ok ? labels.sheetRenamed(name.trim()) : structureMessage(labels, result));
    return result.ok;
  };

  const removeSheet = (target: string): void => {
    const { name } = workbook.sheetOrFirst(target);
    const result = workbook.removeSheet(target);
    if (!result.ok) {
      announce(structureMessage(labels, result));
      return;
    }
    if (target === sheetId) {
      switchSheet(result.sheetId);
    }
    announce(labels.sheetRemoved(name));
  };

  const setFormat = (format: ColumnFormat | null): void => {
    if (capabilities.formatting === null || selection === null) {
      return;
    }
    const cells = selection.ranges.flatMap((range) => {
      const block = gridRangeBlock(range, layout);
      return block.rowIds.flatMap((rowId) => block.columnIds.map((columnId) => ({ rowId, columnId })));
    });
    workbook.setCellFormat(sheetId, cells, format);
  };

  const goTo = (text: string): boolean => {
    const reference = workbook.resolveReference(sheetId, text);
    if (reference === null) {
      if (capabilities.formulas !== null && selection !== null) {
        const range = workbookRangeAddress(gridRangeBounds(activeGridRange(selection), layout));
        const named = workbook.defineName(text.trim(), sheetId, range);
        announce(named.ok ? labels.nameDefined(text.trim()) : labels.unknownReference(text));
        return named.ok;
      }
      announce(labels.unknownReference(text));
      return false;
    }
    const target = workbook.sheetOrFirst(reference.sheetId);
    switchSheet(target.id);
    const targetLayout = sheetLayout(target.document.model.rowIds, target.columns, pinned(target.id));
    state.update("selection", boundsSelection(targetLayout, reference.bounds), "user");
    return true;
  };

  const runKey = (input: GridKeyInput, pageRows: number): boolean => {
    const command = resolveGridKey(input, { platform: platform.platform(), direction });
    if (command === null) {
      return false;
    }
    switch (command.type) {
      case "type":
        beginEdit(command.text, "cell");
        return capabilities.editing;
      case "edit":
        beginEdit(undefined, "cell");
        return capabilities.editing;
      case "cancel":
        setCopied(null);
        return copied !== null;
      case "clear":
        clear();
        return capabilities.editing;
      case "undo":
        undo();
        return capabilities.history !== null;
      case "redo":
        redo();
        return capabilities.history !== null;
      case "fill":
        fill(command.direction);
        return capabilities.fill;
      case "commit-all":
      case "copy":
      case "cut":
      case "paste":
        return false;
      default: {
        const ranges = capabilities.ranges;
        const moved = navigateGridSelection(selection, layout, ranges ? command : withoutExtend(command), {
          pageRows,
          isEmpty: (rowIndex, columnIndex) => {
            const cell = gridCellAt(layout, rowIndex, columnIndex);
            return cell === null || workbook.value(sheetId, cell.rowId, cell.columnId) === null;
          },
        });
        if (command.type === "advance" && tabbedPastEdge(selection, moved.selection, command.direction)) {
          return false;
        }
        if (moved.handled && (ranges || command.type === "move" || command.type === "page" || command.type === "advance")) {
          setSelection(moved.selection);
          return true;
        }
        return false;
      }
    }
  };

  const { past, future } = sheet.document.history;
  return {
    sheet,
    layout,
    selection,
    edit,
    review,
    copied: copied?.sheetId === sheetId ? copied.bounds : null,
    fillPreview,
    message,
    canUndo: capabilities.history !== null && past.length > 0,
    canRedo: capabilities.history !== null && future.length > 0,
    select,
    selectRows,
    selectColumns,
    selectAll,
    selectBounds,
    runKey,
    beginEdit,
    changeDraft,
    commitEdit,
    commitAll,
    cancelEdit,
    copyText,
    pasteText,
    copyToClipboard,
    pasteFromClipboard,
    confirmPaste,
    cancelPaste,
    clear,
    fill,
    previewFill,
    applyFill,
    endFillPreview,
    undo,
    redo,
    retry,
    keepTheirs,
    dismiss,
    switchSheet,
    addSheet,
    renameSheet,
    removeSheet,
    setFormat,
    goTo,
    announce,
  };
}
