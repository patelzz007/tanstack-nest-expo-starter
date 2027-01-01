import { DataTable, type DataTableColumnDef } from "@repo/ui/components/data-table";
import type * as React from "react";

import {
  getSectionId,
  SectionStatusBadge,
  type DocumentSection,
  useSectionsSource,
  FIRST_THREE_SECTIONS,
  EVERY_SECTION,
} from "./data-table-sample";

/** Only the two fields a reader compares down the list. */
const COLUMNS: readonly DataTableColumnDef<DocumentSection>[] = [
  { accessorKey: "header", header: "Section", size: 200 },
  {
    accessorKey: "status",
    header: "Status",
    size: 140,
    cell: ({ row }): React.JSX.Element => <SectionStatusBadge status={row.original.status} />,
  },
];

/** A narrow table with the few columns that fit it. */
export function DataTableDo2Example(): React.JSX.Element {
  const source = useSectionsSource(FIRST_THREE_SECTIONS);
  return (
    <div className="w-full max-w-sm">
      <DataTable
        source={source}
        initialState={EVERY_SECTION}
        columns={COLUMNS}
        getRowId={getSectionId}
        aria-label="Proposal sections"
      />
    </div>
  );
}
