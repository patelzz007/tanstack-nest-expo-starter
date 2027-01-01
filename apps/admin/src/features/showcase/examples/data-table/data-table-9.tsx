import {
  columnLayout,
  columnSizing,
  DataTable,
  pagination,
  sorting,
  useDataTablePreferences,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import { DataTableFrame } from "./data-table-frame";
import {
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  useSectionsSource,
} from "./data-table-sample";

/**
 * `columnSizing()` puts a resize handle on each header's edge and the width commands in its column menu; `columnLayout()`
 * adds the Layout menu, which fits or resets every column at once. At module scope: the table reads its list once.
 */
const FEATURES = [sorting(), columnSizing({ minWidth: 80 }), columnLayout(), pagination({ pageSizes: SECTION_PAGE_SIZES })];

/** The grid's id in this browser's preferences, and the columns whose widths are kept. */
const GRID_ID = "showcase.data-table.resizable-columns";
const COLUMN_IDS: readonly string[] = ["header", "type", "status", "target", "limit", "reviewer"];

/**
 * Every way to resize a column. Point at the header row and each resizable edge shows a line; drag one, and a guide
 * and the width follow the pointer. Focus an edge with Tab and use the arrow keys (Shift for a bigger step), Home and
 * End for the narrowest and widest, Enter or a double-click to fit the content. A column's menu shows its width, fits
 * it, sets an exact width or resets it. The widths are kept in this browser's grid preferences, so they are still
 * there after a reload.
 */
export function DataTable9Example(): React.JSX.Element {
  const source = useSectionsSource();
  const { preferences, update } = useDataTablePreferences({ scope: { gridId: GRID_ID }, columnIds: COLUMN_IDS });
  return (
    <DataTableFrame
      title="Proposal sections"
      description="Drag a header's edge, or use its column menu. Your widths stay for your next visit."
    >
      <DataTable
        source={source}
        columns={SECTION_COLUMN_DEFS}
        getRowId={getSectionId}
        aria-label="Proposal sections with resizable columns"
        features={FEATURES}
        initialState={SECTION_FIRST_PAGE}
        columnSizing={preferences.columns.widths}
        onColumnSizingChange={(widths): void => update((current) => ({ ...current, columns: { ...current.columns, widths } }))}
      />
    </DataTableFrame>
  );
}
