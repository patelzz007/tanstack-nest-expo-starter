import { DataTable } from "@repo/ui/components/data-table";
import type * as React from "react";

import { getSectionId, SECTION_COLUMN_DEFS, useSectionsSource, FIRST_THREE_SECTIONS, EVERY_SECTION } from "./data-table-sample";

/** A narrow table with every field: the reader scrolls sideways and loses their row. */
export function DataTableDont2Example(): React.JSX.Element {
  const source = useSectionsSource(FIRST_THREE_SECTIONS);
  return (
    <div className="w-full max-w-sm">
      <DataTable
        source={source}
        initialState={EVERY_SECTION}
        columns={SECTION_COLUMN_DEFS}
        getRowId={getSectionId}
        aria-label="Proposal sections"
      />
    </div>
  );
}
