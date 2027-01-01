import {
  bulkActions,
  DataTable,
  pagination,
  rowSelection,
  type BulkAction,
  type GridBulkActionCommand,
  type GridCommandPort,
  type GridCommandResult,
  type GridRecordTarget,
} from "@repo/ui/components/data-table";
import { CircleCheck, Trash2 } from "lucide-react";
import * as React from "react";

import {
  DOCUMENT_SECTIONS,
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  type DocumentSection,
} from "./data-table-sample";

/**
 * The ids a bulk action reaches among local rows: the ticked ids, or every row but the unticked ones when the reader
 * chose "Select all matching". This table has no filter or search, so every row matches.
 */
export function targetIds(target: GridRecordTarget, sections: readonly DocumentSection[]): ReadonlySet<string> {
  if (target.kind === "rows") return new Set(target.rowIds);
  const excluded = new Set(target.excludedRowIds);
  return new Set(sections.map(getSectionId).filter((id): boolean => !excluded.has(id)));
}

/** The sections after a bulk action: marked done, or deleted. */
export function applyBulkAction(
  sections: readonly DocumentSection[],
  actionId: string,
  ids: ReadonlySet<string>,
): readonly DocumentSection[] {
  if (actionId === "delete") return sections.filter((section): boolean => !ids.has(section.id));
  return sections.map((section): DocumentSection => (ids.has(section.id) ? { ...section, status: "Done" } : section));
}

const ACTIONS: readonly BulkAction[] = [
  { id: "mark-done", label: "Mark done", icon: <CircleCheck aria-hidden="true" /> },
  { id: "delete", label: "Delete", icon: <Trash2 aria-hidden="true" />, destructive: true },
];

/**
 * Row checkboxes open a bar with the bulk actions. An action is a command with a target: the ticked ids, or every row
 * the query matches (after a count confirmation). Ticks follow their rows by id through a sort or a page change, and
 * the selection is cleared once the command applies.
 */
export function DataTable4Example(): React.JSX.Element {
  const [sections, setSections] = React.useState<readonly DocumentSection[]>(DOCUMENT_SECTIONS);

  const features = React.useMemo(() => {
    const port: GridCommandPort<GridBulkActionCommand> = {
      execute: async (command: GridBulkActionCommand): Promise<GridCommandResult> => {
        setSections((current) => applyBulkAction(current, command.actionId, targetIds(command.target, current)));
        return { kind: "applied", commandId: command.commandId };
      },
    };
    return [
      rowSelection({ rowLabel: (row): string => row.getValue<string>("header") }),
      bulkActions({ port, actions: ACTIONS }),
      pagination({ pageSizes: SECTION_PAGE_SIZES }),
    ];
  }, []);

  return (
    <DataTable
      data={sections}
      columns={SECTION_COLUMN_DEFS}
      getRowId={getSectionId}
      aria-label="Proposal sections"
      features={features}
      initialState={SECTION_FIRST_PAGE}
    />
  );
}
