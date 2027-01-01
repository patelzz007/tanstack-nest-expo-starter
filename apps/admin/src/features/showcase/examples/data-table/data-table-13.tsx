import { DataTable, density, type GridState } from "@repo/ui/components/data-table";
import type * as React from "react";

import { getSectionId, SECTION_COLUMN_DEFS, useSectionsSource, EVERY_SECTION } from "./data-table-sample";

/** The tallest the table grows before its body scrolls, in pixels. A bounded table keeps its header in view. */
const MAX_HEIGHT = 320;

/** `density()` adds the Density menu to the toolbar; the table starts compact. */
const FEATURES = [density()];
const INITIAL_STATE: Partial<GridState> = { ...EVERY_SECTION, density: "compact" };

/**
 * The look is the page's to set through `className`, which lands on the `<table>`: a tint on every other row, lines
 * between columns, and `w-auto` so each column is as wide as its content instead of the table filling its box.
 */
const LOOK = "w-auto [&_tbody>tr:nth-child(even)]:bg-muted/40 [&_td]:border-e [&_th]:border-e [&_tr>*:last-child]:border-e-0";

/**
 * Compact rows, stripes, column lines, content-sized columns, and a header that stays in view while the body scrolls
 * (which `maxHeight` turns on). The Density menu switches between compact, default and spacious rows.
 */
export function DataTable13Example(): React.JSX.Element {
  const source = useSectionsSource();
  return (
    <DataTable
      source={source}
      columns={SECTION_COLUMN_DEFS}
      getRowId={getSectionId}
      aria-label="Proposal sections"
      features={FEATURES}
      initialState={INITIAL_STATE}
      maxHeight={MAX_HEIGHT}
      className={LOOK}
    />
  );
}
