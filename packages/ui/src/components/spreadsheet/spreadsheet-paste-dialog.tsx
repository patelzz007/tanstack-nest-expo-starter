"use client";

// The paste preview (spec §5.7 "Clipboard"): shown before a paste where some cells refuse the text, or one that
// changes many cells. It says what will change, what cannot be pasted and why, what already holds the value and what
// falls off the sheet, then pastes by the sheet's policy: the valid cells, or nothing until every cell takes it.

import { workbookCellAddress, type GridSelectionLayout, mapValue } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@repo/ui/components/dialog";
import * as React from "react";

import type { SpreadsheetLabels } from "../../internal/data-grid/features/spreadsheet/spreadsheet-labels";
import type { SpreadsheetPasteReview } from "../../internal/data-grid/features/spreadsheet/use-spreadsheet-controller";

/** What the dialog needs. */
export interface SpreadsheetPasteDialogProps {
  readonly review: SpreadsheetPasteReview | null;
  readonly layout: GridSelectionLayout;
  readonly labels: SpreadsheetLabels;
  readonly policy: "valid-cells" | "all-or-nothing";
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/** The most refusals listed; the count says how many there are. */
const LISTED = 5;

/** The Spreadsheet's paste preview. */
export function SpreadsheetPasteDialog(props: SpreadsheetPasteDialogProps): React.JSX.Element {
  const { review, layout, labels, policy, onConfirm, onCancel } = props;
  const preview = review?.preview ?? null;
  const failures = preview?.failures ?? [];
  const blocked = policy === "all-or-nothing" && failures.length > 0;
  return (
    <Dialog open={preview !== null} onOpenChange={() => onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{labels.pasteTitle}</DialogTitle>
          <DialogDescription>{labels.pasteChanges(preview?.changes.length ?? 0)}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2 text-sm">
          {failures.length > 0 ? <p className="font-medium text-destructive">{labels.pasteFailures(failures.length)}</p> : null}
          {failures.length > 0 ? (
            <ul className="flex flex-col gap-1">
              {failures.slice(0, LISTED).map((failure) => (
                <li key={`${failure.rowId}:${failure.columnId}`}>
                  <span className="font-mono">
                    {workbookCellAddress(
                      mapValue(layout.rowIndexById, failure.rowId, 0),
                      mapValue(layout.columnIndexById, failure.columnId, 0),
                    )}
                  </span>{" "}
                  {failure.message}
                </li>
              ))}
            </ul>
          ) : null}
          {preview !== null && preview.unchanged > 0 ? <p>{labels.pasteUnchanged(preview.unchanged)}</p> : null}
          {preview !== null && preview.clipped.rows + preview.clipped.columns > 0 ? (
            <p>{labels.pasteClipped(preview.clipped.rows, preview.clipped.columns)}</p>
          ) : null}
          {blocked ? <p className="text-destructive">{labels.pasteBlocked}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            {labels.cancel}
          </Button>
          <Button disabled={blocked} onClick={onConfirm}>
            {failures.length > 0 ? labels.pasteValid : labels.pasteAll}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
