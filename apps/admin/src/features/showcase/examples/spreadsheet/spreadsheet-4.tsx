import { BudgetLineRowSchema } from "@repo/contracts/showcase";
import { Button } from "@repo/ui/components/button";
import {
  clipboard,
  editing,
  fillHandle,
  formatting,
  formulas,
  history,
  rangeSelection,
  Spreadsheet,
  type SpreadsheetTransactionEvent,
} from "@repo/ui/components/spreadsheet";
import { Plus } from "lucide-react";
import * as React from "react";

import { useShowcaseSheetRows } from "@/features/showcase/application/showcase-sheet-rows";

import {
  applyBudgetChanges,
  BUDGET_COLUMNS,
  BUDGET_DATASET,
  getBudgetLineId,
  SHEET_LOCALE,
  type BudgetLine,
} from "./spreadsheet-sample";

const SHOWN_LINE_COUNT = 4;

/**
 * Every feature of the preset, with one conditional rule: a line with no item yet is tinted as new, the whole row, until its item is
 * typed. The rule reads the cell's value and never changes a record.
 */
const FEATURES = [
  rangeSelection(),
  clipboard(),
  editing(),
  history(),
  fillHandle(),
  formulas(),
  formatting({
    rules: [
      {
        id: "new-line",
        scope: "row",
        columnId: "item",
        condition: { kind: "text", operator: "empty" },
        style: { tone: "info", surface: "soft" },
      },
    ],
  }),
];

/** The lines with one empty line added at the end. Its id ends in its row number, as every line's does. */
export function addBudgetLine(lines: readonly BudgetLine[]): readonly BudgetLine[] {
  const line: BudgetLine = { id: `new-${String(lines.length + 1)}`, item: "", category: "", quantity: 0, unitPrice: 0 };
  return [...lines, line];
}

/**
 * The sheet keeps its own copy of the first lines the API serves (it adds lines of its own, so it is not reordered:
 * no sort or filter), so a new line is the example's to add: "Add budget line" appends an empty line to `data`, tinted as new until its item is typed. Every change the sheet made is read back into the lines first
 * (`onTransaction`), so adding a line never loses an edit.
 */
export function Spreadsheet4Example(): React.JSX.Element {
  const served = useShowcaseSheetRows(BUDGET_DATASET, BudgetLineRowSchema, SHOWN_LINE_COUNT);
  const [lines, setLines] = React.useState<readonly BudgetLine[]>(served);

  const handleTransaction = React.useCallback((event: SpreadsheetTransactionEvent): void => {
    // The budget is the only sheet here: no `sheets()` feature adds another.
    setLines((current) => applyBudgetChanges(current, event.document));
  }, []);

  const handleAdd = React.useCallback((): void => {
    setLines(addBudgetLine);
  }, []);

  return (
    <div className="flex w-full flex-col items-start gap-2">
      <Spreadsheet
        data={lines}
        columns={BUDGET_COLUMNS}
        getRowId={getBudgetLineId}
        features={FEATURES}
        onTransaction={handleTransaction}
        locale={SHEET_LOCALE}
        height={280}
        aria-label="Budget"
        className="w-full"
      />
      <Button size="sm" variant="outline" onClick={handleAdd}>
        <Plus aria-hidden="true" />
        Add budget line
      </Button>
    </div>
  );
}
