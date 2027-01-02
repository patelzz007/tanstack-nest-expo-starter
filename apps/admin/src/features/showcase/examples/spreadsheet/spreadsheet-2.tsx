import type { GridCommand } from "@repo/ui-kit-logic";
import {
  clipboard,
  editing,
  fillHandle,
  formulas,
  history,
  rangeSelection,
  Spreadsheet,
  type SpreadsheetTransactionEvent,
} from "@repo/ui/components/spreadsheet";
import * as React from "react";

import { BUDGET_COLUMNS, getBudgetLineId, SHEET_LOCALE, useBudgetLines } from "./spreadsheet-sample";

/** Ranges, the clipboard, typing, undo and the fill handle; formulas for the Total column. Read once, at mount. */
const FEATURES = [rangeSelection(), clipboard(), editing(), history(), fillHandle(), formulas()];

/** How many cells one command wrote or cleared. A command on whole rows writes none here. */
export function cellsOfCommand(command: GridCommand): number {
  switch (command.type) {
    case "set-cells":
    case "clear-cells":
    case "paste-cells":
      return command.cells.length;
    case "fill-range":
      return command.target.rowIds.length * command.target.columnIds.length;
    default:
      return 0;
  }
}

/** What a change did, in a few words: `paste: 6 cells`. A local undo or redo carries no transaction. */
export function describeTransaction(event: SpreadsheetTransactionEvent): string {
  const { transaction } = event;
  if (transaction === null) {
    return event.kind === "undo" ? "undo" : "redo";
  }
  const cells = transaction.commands.reduce((sum: number, command: GridCommand): number => sum + cellsOfCommand(command), 0);
  return `${transaction.origin}: ${String(cells)} ${cells === 1 ? "cell" : "cells"}`;
}

/**
 * Select a block, then copy (Ctrl or Cmd + C), cut (X) or paste (V): the clipboard holds tab-separated text, so a
 * block moves to and from any spreadsheet. Delete clears the selection, and dragging the fill handle (or Ctrl or Cmd +
 * D) repeats cells. Each of these is one transaction, and one undo. The status bar counts and sums the selection;
 * Total is read-only, so a paste over it is refused and the rest still lands.
 */
export function Spreadsheet2Example(): React.JSX.Element {
  const [lastChange, setLastChange] = React.useState("Nothing changed yet");

  const handleTransaction = React.useCallback((event: SpreadsheetTransactionEvent): void => {
    setLastChange(describeTransaction(event));
  }, []);

  return (
    <div className="flex w-full flex-col gap-2">
      <Spreadsheet
        source={useBudgetLines()}
        columns={BUDGET_COLUMNS}
        getRowId={getBudgetLineId}
        features={FEATURES}
        onTransaction={handleTransaction}
        locale={SHEET_LOCALE}
        height={320}
        aria-label="Budget"
      />
      <p className="text-xs text-muted-foreground tabular-nums">Last change: {lastChange}</p>
    </div>
  );
}
