"use client";

// The formula bar: the name box (the active range's A1 address; type an address, a range, `Sheet!A1` or a name and
// press Enter to go there, or a new name to name the selection) and the active cell's edit text, which opens the
// editor in the bar. An error value's reason shows beside it, so it is never only in a tooltip.

import {
  activeGridRange,
  gridRangeBounds,
  workbookRangeAddress,
  type FormatContext,
  type GridPlatform,
  type SpreadsheetWorkbook,
} from "@repo/ui-kit-logic";
import * as React from "react";

import type { SpreadsheetCapabilities } from "../../internal/data-grid/features/spreadsheet/spreadsheet-features";
import { spreadsheetEditorKey } from "../../internal/data-grid/features/spreadsheet/spreadsheet-keyboard";
import type { SpreadsheetLabels } from "../../internal/data-grid/features/spreadsheet/spreadsheet-labels";
import type { SpreadsheetController } from "../../internal/data-grid/features/spreadsheet/use-spreadsheet-controller";

/** What the formula bar needs. */
export interface SpreadsheetFormulaBarProps {
  readonly id: string;
  readonly controller: SpreadsheetController;
  readonly workbook: SpreadsheetWorkbook;
  readonly capabilities: SpreadsheetCapabilities;
  readonly labels: SpreadsheetLabels;
  readonly platform: GridPlatform;
  readonly format: FormatContext;
}

const FIELD =
  "h-8 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:outline-hidden focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

/** The Spreadsheet's formula bar. */
export function SpreadsheetFormulaBar(props: SpreadsheetFormulaBarProps): React.JSX.Element {
  const { id, controller, workbook, capabilities, labels, platform, format } = props;
  const { selection, layout, sheet, edit } = controller;
  const [nameDraft, setNameDraft] = React.useState<string | null>(null);
  const address = selection === null ? "" : workbookRangeAddress(gridRangeBounds(activeGridRange(selection), layout));
  const active = selection?.active ?? null;
  const session = edit.session;
  const text =
    session.status === "idle"
      ? active === null
        ? ""
        : workbook.editText(sheet.id, active.rowId, active.columnId)
      : session.draft;
  const display = active === null ? null : workbook.display(sheet.id, active.rowId, active.columnId, format);
  const names = workbook.names();

  const onNameKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "Enter" && nameDraft !== null) {
      event.preventDefault();
      controller.goTo(nameDraft);
      setNameDraft(null);
    } else if (event.key === "Escape") {
      setNameDraft(null);
    }
  };

  const onFormulaKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    const action = spreadsheetEditorKey(event, platform);
    if (action === null) {
      return;
    }
    event.preventDefault();
    if (action.kind === "cancel") {
      controller.cancelEdit();
    } else if (action.kind === "commit-all") {
      controller.commitAll();
    } else {
      controller.commitEdit(action.move);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        aria-label={labels.nameBox}
        list={capabilities.formulas === null ? undefined : `${id}-names`}
        value={nameDraft ?? address}
        onChange={(event) => setNameDraft(event.target.value)}
        onKeyDown={onNameKeyDown}
        onBlur={() => setNameDraft(null)}
        className={`${FIELD} w-28 font-mono`}
      />
      {capabilities.formulas === null ? null : (
        <datalist id={`${id}-names`}>
          {names.map((name) => (
            <option key={name.name} value={name.name} />
          ))}
        </datalist>
      )}
      <span aria-hidden="true" className="font-mono text-xs text-muted-foreground italic">
        fx
      </span>
      <input
        aria-label={labels.formulaBar}
        value={text}
        readOnly={!capabilities.editing}
        onFocus={() => controller.beginEdit(undefined, "bar")}
        onChange={(event) => controller.changeDraft(event.target.value)}
        onKeyDown={onFormulaKeyDown}
        className={`${FIELD} min-w-40 flex-1 font-mono`}
      />
      {display?.kind === "error" ? (
        <span className="text-xs text-destructive">
          {display.code}: {labels.errorReason(display.reason)}
        </span>
      ) : null}
    </div>
  );
}
