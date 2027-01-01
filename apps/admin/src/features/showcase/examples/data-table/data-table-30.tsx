import { DataTable, filtering, sorting, type DataTableColumnDef, type GridState } from "@repo/ui/components/data-table";
import type * as React from "react";

import { DOCUMENT_SECTIONS, SectionStatusBadge, STATUS_FILTER_EDITOR, type DocumentSection } from "./data-table-sample";

/** A section with the day it is due. The day is stored as the epoch milliseconds of its midnight in UTC. */
interface DueSection extends DocumentSection {
  readonly dueOnEpochMs: number;
}

/** A due section's stable id. */
function getDueSectionId(section: DueSection): string {
  return section.id;
}

/** Sample due days: one section every other day of November 2026, in the order of the sample. */
const FIRST_DUE_DAY_MS = Date.UTC(2026, 10, 1);
const DAY_MS = 86_400_000;
const DAYS_BETWEEN_SECTIONS = 2;
const SHOWN_SECTION_COUNT = 12;

const DUE_SECTIONS: readonly DueSection[] = DOCUMENT_SECTIONS.slice(0, SHOWN_SECTION_COUNT).map((section, index) => ({
  ...section,
  dueOnEpochMs: FIRST_DUE_DAY_MS + index * DAYS_BETWEEN_SECTIONS * DAY_MS,
}));

/**
 * A due DAY reads as the same day wherever the reader sits, so both its text and its filter use UTC. A moment in time
 * ("created at") would use the reader's own zone instead: leave `timeZone` out of `filtering()` for that.
 */
const DUE_DAY_ZONE = "UTC";
const DUE_DAY_FORMAT = new Intl.DateTimeFormat("en-MY", { dateStyle: "medium", timeZone: DUE_DAY_ZONE });

const COLUMNS: readonly DataTableColumnDef<DueSection>[] = [
  { accessorKey: "header", header: "Section", size: 260 },
  {
    accessorKey: "status",
    header: "Status",
    size: 140,
    cell: ({ row }): React.JSX.Element => <SectionStatusBadge status={row.original.status} />,
  },
  {
    accessorKey: "dueOnEpochMs",
    header: "Due",
    size: 160,
    meta: { label: "Due date" },
    cell: ({ row }): React.JSX.Element => (
      <time dateTime={new Date(row.original.dueOnEpochMs).toISOString()}>{DUE_DAY_FORMAT.format(row.original.dueOnEpochMs)}</time>
    ),
  },
  { accessorKey: "reviewer", header: "Reviewer", size: 180 },
];

/** A `date-range` filter over the due day, beside the status filter, and sorting. */
const FEATURES = [
  filtering({ columns: { dueOnEpochMs: { kind: "date-range" }, status: STATUS_FILTER_EDITOR }, timeZone: DUE_DAY_ZONE }),
  sorting(),
];

/** The table opens soonest first. */
const INITIAL_STATE: Partial<GridState> = { sorting: [{ id: "dueOnEpochMs", desc: false }] };

/**
 * A `date-range` filter picks a range of days from a calendar; both end days are included. Pick the first day, then
 * the last. It works together with the other filters, and "Clear dates" inside it removes only the range.
 */
export function DataTable30Example(): React.JSX.Element {
  return (
    <DataTable
      data={DUE_SECTIONS}
      columns={COLUMNS}
      getRowId={getDueSectionId}
      aria-label="Sections by due date"
      features={FEATURES}
      initialState={INITIAL_STATE}
    />
  );
}
