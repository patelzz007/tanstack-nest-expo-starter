import { Button } from "@repo/ui/components/button";
import { Spreadsheet, spreadsheetPreset, validation } from "@repo/ui/components/spreadsheet";
import * as React from "react";

import {
  BUDGET_COLUMNS,
  BUDGET_VALIDATOR,
  getBudgetLineId,
  holdSaves,
  SHEET_LOCALE,
  type HeldSaves,
  useBudgetLines,
} from "./spreadsheet-sample";

/** The whole preset, and the budget's own rules: whole quantities, prices that are not negative. */
const FEATURES = [...spreadsheetPreset(), validation({ validator: BUDGET_VALIDATOR })];

/**
 * Type "many" or "1.5" into a Quantity cell: the column's type or the budget's validator refuses it, the editor says
 * why and stays open, and nothing is written. A good edit goes to the sheet's `commandPort`, and its cells are marked
 * "Saving" until the save lands; here Save lets every waiting change land at once. Undo waits until they have.
 */
export function Spreadsheet3Example(): React.JSX.Element {
  const [waiting, setWaiting] = React.useState(0);
  const [saves] = React.useState((): HeldSaves => holdSaves(setWaiting));
  const source = useBudgetLines();

  return (
    <div className="flex w-full flex-col gap-2">
      <Spreadsheet
        source={source}
        columns={BUDGET_COLUMNS}
        getRowId={getBudgetLineId}
        features={FEATURES}
        commandPort={saves.port}
        locale={SHEET_LOCALE}
        height={320}
        aria-label="Budget"
      />
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground tabular-nums">
          {waiting === 0 ? "Everything is saved." : `${String(waiting)} ${waiting === 1 ? "change" : "changes"} not saved yet`}
        </p>
        <Button size="sm" disabled={waiting === 0} onClick={saves.saveAll}>
          Save
        </Button>
      </div>
    </div>
  );
}
