import { DocumentSectionRowSchema } from "@repo/contracts/showcase";
import {
  editing,
  history,
  rangeSelection,
  Spreadsheet,
  validation,
  type SpreadsheetCellValidator,
  type SpreadsheetColumn,
  type SpreadsheetValidationInput,
  type SpreadsheetValidationResult,
} from "@repo/ui/components/spreadsheet";
import type * as React from "react";
import { z } from "zod";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";
import { useShowcaseSheetCommands } from "@/features/showcase/application/showcase-sheet-writes";

import { DataTableFrame } from "./data-table-frame";
import { getSectionId, parsePageCount, type DocumentSection } from "./data-table-sample";

/** The API's first eight proposal sections. */
export const SECTIONS_DATASET = "document-sections-8";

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

/**
 * Cells edited in place. The DataTable shows and manages records; cell-by-cell editing is the Spreadsheet's job, so
 * this example puts the sections in one. Double-click a cell, or select it and type, press Enter or F2; Enter commits,
 * Escape cancels. A page count refuses text and fractions, and a title cannot be left empty: the editor stays open
 * and says why. Each edit is saved to the API as a change of its row (the cell is marked while it saves), and Undo
 * sends the old value back; the API sorts and filters the sections.
 */
export function DataTable6Example(): React.JSX.Element {
  return (
    <DataTableFrame title="Proposal sections" description="Each edit is saved as you make it; Undo takes it back.">
      <Spreadsheet
        source={useShowcaseDatasetSource(SECTIONS_DATASET, DocumentSectionRowSchema)}
        commandPort={useShowcaseSheetCommands(SECTIONS_DATASET)}
        columns={COLUMNS}
        getRowId={getSectionId}
        features={FEATURES}
        locale="en-MY"
        height={320}
        aria-label="Proposal sections"
      />
    </DataTableFrame>
  );
}
