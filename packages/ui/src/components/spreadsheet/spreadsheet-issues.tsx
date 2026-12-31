"use client";

// Failed saves and conflicts (spec §5.7 "Editing"): each change the server refused stays listed, its cells marked, with
// the way back: try again or dismiss a rejection; for a conflict, keep mine (send it again over theirs), keep theirs,
// or dismiss. A conflict shows both values of each cell. The person's input is kept until they choose.

import {
  mapValue,
  workbookCellAddress,
  type GridCellValue,
  type GridSelectionLayout,
  type GridSettlementIssue,
} from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import * as React from "react";

import type { SpreadsheetLabels } from "../../internal/data-grid/features/spreadsheet/spreadsheet-labels";
import type { SpreadsheetController } from "../../internal/data-grid/features/spreadsheet/use-spreadsheet-controller";

/** What the list needs. */
export interface SpreadsheetIssuesProps {
  readonly issues: readonly GridSettlementIssue[];
  readonly layout: GridSelectionLayout;
  readonly controller: SpreadsheetController;
  readonly labels: SpreadsheetLabels;
}

/** A cell value as text. */
function valueText(value: GridCellValue): string {
  return value === null ? "" : String(value);
}

/** The Spreadsheet's failed saves and conflicts. */
export function SpreadsheetIssues(props: SpreadsheetIssuesProps): React.JSX.Element | null {
  const { issues, layout, controller, labels } = props;
  if (issues.length === 0) {
    return null;
  }
  const address = (rowId: string, columnId: string): string =>
    workbookCellAddress(mapValue(layout.rowIndexById, rowId, 0), mapValue(layout.columnIndexById, columnId, 0));
  return (
    <div className="flex flex-col gap-2">
      {issues.map((issue) => {
        const id = issue.transaction.id;
        return (
          <div
            key={id}
            role="alert"
            className="flex flex-col gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"
          >
            <p>{issue.kind === "rejected" ? labels.issueRejected(issue.reason) : labels.issueConflict(issue.conflicts.length)}</p>
            {issue.kind === "conflict" ? (
              <table className="w-fit text-xs">
                <thead>
                  <tr>
                    <th scope="col" className="pe-4 text-start" />
                    <th scope="col" className="pe-4 text-start">
                      {labels.yourValue}
                    </th>
                    <th scope="col" className="text-start">
                      {labels.theirValue}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {issue.conflicts.map((conflict) => (
                    <tr key={`${conflict.rowId}:${conflict.columnId}`}>
                      <th scope="row" className="pe-4 text-start font-mono">
                        {address(conflict.rowId, conflict.columnId)}
                      </th>
                      <td className="pe-4">{valueText(conflict.local)}</td>
                      <td>{valueText(conflict.server)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => controller.retry(id)}>
                {issue.kind === "conflict" ? labels.keepMine : labels.retry}
              </Button>
              {issue.kind === "conflict" ? (
                <Button size="sm" variant="outline" onClick={() => controller.keepTheirs(id)}>
                  {labels.keepTheirs}
                </Button>
              ) : null}
              <Button size="sm" variant="ghost" onClick={() => controller.dismiss(id)}>
                {labels.dismiss}
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
