import { bulkActions, DataTable, pagination, rowSelection, type BulkAction } from "@repo/ui/components/data-table";
import { CircleCheck, Trash2 } from "lucide-react";
import * as React from "react";

import { useRowChanges } from "./data-table-extra-shared";
import {
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  useSectionsSource,
} from "./data-table-sample";
import { sectionBulkPort } from "./data-table-section-writes";

/** The API's twenty sections, its own copy for this example: its bulk changes change no other example's rows. */
export const BULK_DATASET = "document-sections-bulk";

const ACTIONS: readonly BulkAction[] = [
  { id: "mark-done", label: "Mark done", icon: <CircleCheck aria-hidden="true" /> },
  { id: "delete", label: "Delete", icon: <Trash2 aria-hidden="true" />, destructive: true },
];

/**
 * Row checkboxes open a bar with the bulk actions. An action is a command with a target: the ticked ids, or every row
 * the query matches (after a count confirmation), which the API finds. Mark done is one change of the matching rows;
 * Delete removes each. Ticks follow their rows by id through a sort or a page change, and the selection is cleared once
 * the command applies.
 */
export function DataTable4Example(): React.JSX.Element {
  const source = useSectionsSource(BULK_DATASET);
  const changes = useRowChanges();

  const features = React.useMemo(() => {
    const port = sectionBulkPort(BULK_DATASET, source, changes);
    return [
      rowSelection({ rowLabel: (row): string => row.getValue<string>("header") }),
      bulkActions({ port, actions: ACTIONS }),
      pagination({ pageSizes: SECTION_PAGE_SIZES }),
    ];
  }, [source, changes]);

  return (
    <DataTable
      source={source}
      columns={SECTION_COLUMN_DEFS}
      getRowId={getSectionId}
      aria-label="Proposal sections"
      features={features}
      initialState={SECTION_FIRST_PAGE}
    />
  );
}
