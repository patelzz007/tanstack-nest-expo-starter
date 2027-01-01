import {
  bulkActions,
  DataTable,
  pagination,
  rowSelection,
  type BulkAction,
  type GridBulkActionCommand,
} from "@repo/ui/components/data-table";
import { CircleCheck, Trash2 } from "lucide-react";
import * as React from "react";

import type { ShowcaseRowWrite } from "@/features/showcase/application/showcase-dataset-source";

import { type PlannedChanges, servedBulkPort, type UniformChange, useRowChanges } from "./data-table-extra-shared";
import {
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  type DocumentSection,
  useSectionsSource,
} from "./data-table-sample";

/** The API's twenty sections, its own copy for this example: its bulk changes change no other example's rows. */
export const BULK_DATASET = "document-sections-bulk";

/** Mark done is the same change of every row it reaches, so the API finds and changes them itself. */
export function uniformChange(command: GridBulkActionCommand): UniformChange | null {
  return command.actionId === "mark-done" ? { where: null, changes: { status: "Done" } } : null;
}

/** Delete removes each row the action reaches, as the API holds them now. */
export function deletions(sections: readonly DocumentSection[]): PlannedChanges {
  return {
    ok: true,
    changes: sections.map((section): ShowcaseRowWrite => ({
      kind: "remove",
      datasetId: BULK_DATASET,
      rowId: section.id,
      version: null,
    })),
  };
}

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
    const port = servedBulkPort({
      datasetId: BULK_DATASET,
      source,
      changes,
      idOf: getSectionId,
      uniform: uniformChange,
      plan: deletions,
    });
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
