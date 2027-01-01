import { DataTable, type DataTableColumnDef } from "@repo/ui/components/data-table";
import type * as React from "react";

import { DOCUMENT_SECTIONS, getSectionId, SectionStatusBadge, type DocumentSection } from "./data-table-sample";

const SHOWN_SECTION_COUNT = 3;
const SECTIONS: readonly DocumentSection[] = DOCUMENT_SECTIONS.slice(0, SHOWN_SECTION_COUNT);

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
  return (
    <div className="w-full max-w-sm">
      <DataTable data={SECTIONS} columns={COLUMNS} getRowId={getSectionId} aria-label="Proposal sections" />
    </div>
  );
}
