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
} from "@repo/ui/components/spreadsheet";
import { Plus } from "lucide-react";
import * as React from "react";

import {
  type ShowcaseRowWrite,
  useShowcaseDatasetSource,
  useShowcaseRowCommands,
} from "@/features/showcase/application/showcase-dataset-source";
import { useShowcaseSheetCommands } from "@/features/showcase/application/showcase-sheet-writes";

import { BUDGET_COLUMNS, getBudgetLineId, SHEET_LOCALE } from "./spreadsheet-sample";

/** The draft budget's dataset in the API: a copy of the budget's first four lines, which this sheet edits and adds to. */
export const BUDGET_DRAFT_DATASET = "budget-lines-draft";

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

/** The command the "Add budget line" button sends. */
interface AddLineCommand {
  readonly type: "add-budget-line";
  readonly commandId: string;
}

/** An empty line, added after the last: no item or category yet, and nothing bought. The API makes its id. */
export function addLineWrite(command: AddLineCommand): readonly ShowcaseRowWrite[] {
  return [{ kind: "add", datasetId: BUDGET_DRAFT_DATASET, values: { quantity: 0, unitPrice: 0 }, draftId: command.commandId }];
}

/**
 * A draft budget on the API (`budget-lines-draft`): every edit is saved there, and "Add budget line" asks the API for an
 * empty line, which comes back last, tinted as new until its item is typed. A new line's total is a formula of the row
 * it sits on, so the sheet keeps the API's order: no sort or filter.
 */
export function Spreadsheet4Example(): React.JSX.Element {
  const source = useShowcaseDatasetSource(BUDGET_DRAFT_DATASET, BudgetLineRowSchema, { fixedOrder: true });
  const saves = useShowcaseSheetCommands(BUDGET_DRAFT_DATASET);
  const lines = useShowcaseRowCommands(addLineWrite);

  const handleAdd = React.useCallback((): void => {
    void lines.execute({ type: "add-budget-line", commandId: crypto.randomUUID() }, {});
  }, [lines]);

  return (
    <div className="flex w-full flex-col items-start gap-2">
      <Spreadsheet
        source={source}
        commandPort={saves}
        columns={BUDGET_COLUMNS}
        getRowId={getBudgetLineId}
        features={FEATURES}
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
