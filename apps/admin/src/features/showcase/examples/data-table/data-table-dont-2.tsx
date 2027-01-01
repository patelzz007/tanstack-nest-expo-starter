import { DataTable } from "@repo/ui/components/data-table";
import type * as React from "react";

import { DOCUMENT_SECTIONS, getSectionId, SECTION_COLUMN_DEFS, type DocumentSection } from "./data-table-sample";

const SHOWN_SECTION_COUNT = 3;
const SECTIONS: readonly DocumentSection[] = DOCUMENT_SECTIONS.slice(0, SHOWN_SECTION_COUNT);

/** A narrow table with every field: the reader scrolls sideways and loses their row. */
export function DataTableDont2Example(): React.JSX.Element {
  return (
    <div className="w-full max-w-sm">
      <DataTable data={SECTIONS} columns={SECTION_COLUMN_DEFS} getRowId={getSectionId} aria-label="Proposal sections" />
    </div>
  );
}
