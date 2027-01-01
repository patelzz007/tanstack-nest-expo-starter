import { DocumentSectionRowSchema } from "@repo/contracts/showcase";
import {
  editing,
  history,
  rangeSelection,
  Spreadsheet,
  validation,
  type SpreadsheetCellValidator,
  type SpreadsheetColumn,
  type SpreadsheetTransactionEvent,
  type SpreadsheetValidationInput,
  type SpreadsheetValidationResult,
} from "@repo/ui/components/spreadsheet";
import * as React from "react";
import { z } from "zod";

import { useShowcaseSheetRows } from "@/features/showcase/application/showcase-sheet-rows";

import { DataTableFrame } from "./data-table-frame";
import { getSectionId, parsePageCount, type DocumentSection } from "./data-table-sample";

/** The API's first eight proposal sections. */
const SECTIONS_DATASET = "document-sections-8";
const SHOWN_SECTION_COUNT = 8;

/** A section title must say something: the editor stays open with this message until it does. */
export function validateSectionTitle(value: SpreadsheetValidationInput["value"]): string | undefined {
  const title = z.string().safeParse(value);
  return title.success && title.data.trim().length > 0 ? undefined : "A section needs a title";
}

/** The columns whose cells hold a page count. */
const PAGE_COUNT_COLUMNS: ReadonlySet<string> = new Set(["target", "limit"]);

/**
 * The example's rules, beyond what a column's type already refuses (text in a number column): a title is never empty,
 * and a page count is a whole number of pages, never negative.
 */
export function validateSectionCell(input: SpreadsheetValidationInput): SpreadsheetValidationResult {
  if (input.columnId === "header") {
    const message = validateSectionTitle(input.value);
    return message === undefined ? { ok: true } : { ok: false, message };
  }
  if (PAGE_COUNT_COLUMNS.has(input.columnId) && parsePageCount(input.text) === undefined) {
    return { ok: false, message: "A page count is a whole number of pages" };
  }
  return { ok: true };
}

const VALIDATOR: SpreadsheetCellValidator = { validate: validateSectionCell };

/** The status is shown, not edited here: a section is marked done by its reviewer. */
const COLUMNS: readonly SpreadsheetColumn<DocumentSection>[] = [
  { id: "header", header: "Section", accessor: (section) => section.header, type: "text", width: 240, pin: "start" },
  { id: "status", header: "Status", accessor: (section) => section.status, type: "text", width: 120, readOnly: true },
  { id: "target", header: "Target", accessor: (section) => section.target, type: "number", width: 100 },
  { id: "limit", header: "Limit", accessor: (section) => section.limit, type: "number", width: 100 },
  { id: "reviewer", header: "Reviewer", accessor: (section) => section.reviewer, type: "text", width: 180 },
];

/** Selecting cells, editing them, the example's rules, and Undo and Redo (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z). */
const FEATURES = [rangeSelection(), editing(), history(), validation({ validator: VALIDATOR })];

/** How many edits are unsaved after an event of `kind`: a change, a redo or a retry adds one, an undo takes one back. */
export function unsavedAfter(count: number, kind: SpreadsheetTransactionEvent["kind"]): number {
  return kind === "undo" ? Math.max(0, count - 1) : count + 1;
}

/**
 * Cells edited in place. The DataTable shows and manages records; cell-by-cell editing is the Spreadsheet's job, so
 * this example puts the sections in one. Double-click a cell, or select it and type, press Enter or F2; Enter commits,
 * Escape cancels. A page count refuses text and fractions, and a title cannot be left empty: the editor stays open
 * and says why. Every applied change is reported through `onTransaction`, undo and redo included. The sections are
 * read once from the API: the edits are unsaved and live in the sheet, which a new sort or filter would start again
 * from, so this sheet offers neither.
 */
export function DataTable6Example(): React.JSX.Element {
  const sections = useShowcaseSheetRows(SECTIONS_DATASET, DocumentSectionRowSchema, SHOWN_SECTION_COUNT);
  const [unsaved, setUnsaved] = React.useState(0);

  const onTransaction = React.useCallback((event: SpreadsheetTransactionEvent): void => {
    setUnsaved((count) => unsavedAfter(count, event.kind));
  }, []);

  return (
    <DataTableFrame
      title="Proposal sections"
      description={unsaved === 0 ? "No unsaved edits." : `${String(unsaved)} unsaved ${unsaved === 1 ? "edit" : "edits"}.`}
    >
      <Spreadsheet
        data={sections}
        columns={COLUMNS}
        getRowId={getSectionId}
        features={FEATURES}
        onTransaction={onTransaction}
        locale="en-MY"
        height={320}
        aria-label="Proposal sections"
      />
    </DataTableFrame>
  );
}
