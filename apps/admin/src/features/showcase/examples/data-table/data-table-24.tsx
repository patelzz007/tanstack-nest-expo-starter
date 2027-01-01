import { DataTable, rowPinning, sorting } from "@repo/ui/components/data-table";
import type * as React from "react";

import { getSectionId, SECTION_COLUMN_DEFS, useSectionsSource, EVERY_SECTION } from "./data-table-sample";

/** The tallest the table grows before its body scrolls; the header and the pinned rows stay in view. */
const MAX_HEIGHT = 340;

const FEATURES = [sorting(), rowPinning()];

/**
 * A pin menu at the end of every row keeps that row at the top (or the bottom), outside the rows that scroll, whatever
 * the sort. Pin a few sections, then sort a column: the pinned rows stay where they are.
 */
export function DataTable24Example(): React.JSX.Element {
  const source = useSectionsSource();
  return (
    <DataTable
      source={source}
      initialState={EVERY_SECTION}
      columns={SECTION_COLUMN_DEFS}
      getRowId={getSectionId}
      aria-label="Proposal sections"
      features={FEATURES}
      maxHeight={MAX_HEIGHT}
    />
  );
}
