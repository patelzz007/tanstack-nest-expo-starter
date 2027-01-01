import {
  columnOrdering,
  columnPinning,
  columnSizing,
  columnVisibility,
  DataTable,
  pagination,
  sorting,
  type DataTableColumnDef,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import {
  DOCUMENT_SECTIONS,
  getSectionId,
  NUMERIC_META,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  SectionStatusBadge,
  type DocumentSection,
} from "./data-table-sample";

/** Every control a header can carry: it sorts, hides, pins, moves and resizes its column. */
const FEATURES = [
  sorting(),
  columnVisibility(),
  columnPinning(),
  columnOrdering(),
  columnSizing(),
  pagination({ pageSizes: SECTION_PAGE_SIZES }),
];

// What a column allows is declared on the column: `enableSorting`, `enableHiding`, `enablePinning` and
// `enableResizing` each switch one control off for that column only.
const COLUMNS: readonly DataTableColumnDef<DocumentSection>[] = [
  { accessorKey: "header", header: "Section", size: 260, enableHiding: false },
  { accessorKey: "type", header: "Type", size: 170 },
  {
    accessorKey: "status",
    header: "Status",
    size: 140,
    // A status has no meaningful order, so this header is a plain title.
    enableSorting: false,
    cell: ({ row }): React.JSX.Element => <SectionStatusBadge status={row.original.status} />,
  },
  { accessorKey: "target", header: "Target", size: 100, meta: NUMERIC_META },
  { accessorKey: "limit", header: "Limit", size: 100, meta: NUMERIC_META },
  { accessorKey: "reviewer", header: "Reviewer", size: 180, enableResizing: false },
];

/** Every header control at once, with one column that cannot sort (Status) and one that cannot resize (Reviewer). */
export function DataTable11Example(): React.JSX.Element {
  return (
    <DataTable
      data={DOCUMENT_SECTIONS}
      columns={COLUMNS}
      getRowId={getSectionId}
      aria-label="Proposal sections"
      features={FEATURES}
      initialState={SECTION_FIRST_PAGE}
    />
  );
}
