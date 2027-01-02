import { Button } from "@repo/ui/components/button";
import { DataTable } from "@repo/ui/components/data-table";
import { toastMessage } from "@repo/ui/components/toast";
import { FileText } from "lucide-react";
import type * as React from "react";

import { getSectionId, SECTION_COLUMN_DEFS, useSectionsSource, NO_SECTIONS_DATASET, EVERY_SECTION } from "./data-table-sample";

/** Where a real page would open the new section's form. */
function addSection(): void {
  toastMessage.info({ title: "A new section would open here" });
}

/** The empty message: what is missing, why it matters, and the next step. */
const EMPTY_MESSAGE = (
  <div className="flex flex-col items-center gap-2 py-6 text-center">
    <FileText aria-hidden="true" className="size-6 text-muted-foreground" />
    <p className="font-medium">No sections yet</p>
    <p className="text-sm text-muted-foreground">A proposal starts with its cover page.</p>
    <Button size="sm" variant="outline" onClick={addSection}>
      Add section
    </Button>
  </div>
);

/** An empty table that says what is missing and offers the next step, through `emptyMessage`. */
export function DataTableDo1Example(): React.JSX.Element {
  const source = useSectionsSource(NO_SECTIONS_DATASET);
  return (
    <DataTable
      source={source}
      initialState={EVERY_SECTION}
      columns={SECTION_COLUMN_DEFS}
      getRowId={getSectionId}
      aria-label="Proposal sections"
      emptyMessage={EMPTY_MESSAGE}
    />
  );
}
