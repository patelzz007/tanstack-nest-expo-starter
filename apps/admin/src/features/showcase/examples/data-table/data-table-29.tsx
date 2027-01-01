// The DataTable kitchen sink: every everyday feature at once, as the dashboard home page shows it.
//
// This file is the SMART layer. It owns the rows, the columns, the filters, the actions and every string. `DataTable`
// stays dumb: it is told everything through its features and knows nothing about proposals.

import {
  consoleGridWarnings,
  createGridFieldCatalog,
  gridApplied,
  matchGridRows,
  type GridFieldCatalog,
  type GridRecordTarget,
} from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import {
  DataTable,
  exporting,
  recordsPreset,
  savedViews,
  type DataTableFeature,
  type GridBulkActionCommand,
  type GridCommandPort,
  type GridCommandResult,
  mobileCards,
  type RowAction,
} from "@repo/ui/components/data-table";
import { toastMessage } from "@repo/ui/components/toast";
import { CircleCheck, Copy, Eye, Plus, Trash2 } from "lucide-react";
import * as React from "react";

import { DataTableFrame } from "./data-table-frame";
import {
  DOCUMENT_SECTIONS,
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  STATUS_FILTER_EDITOR,
  TYPE_FILTER_EDITOR,
  type DocumentSection,
} from "./data-table-sample";

/**
 * The sections' fields, as a list endpoint's field policy says: what "Select all matching" matches the local rows by.
 * The search reads the section's title and its reviewer only.
 */
export const SECTION_FIELDS: GridFieldCatalog<DocumentSection> = createGridFieldCatalog<DocumentSection>(
  [
    { id: "header", kind: "text", label: "Section", read: (section) => section.header },
    { id: "type", kind: "enum", label: "Type", read: (section) => section.type, searchable: false },
    { id: "status", kind: "enum", label: "Status", read: (section) => section.status, searchable: false },
    { id: "target", kind: "number", label: "Target", read: (section) => section.target },
    { id: "limit", kind: "number", label: "Limit", read: (section) => section.limit },
    { id: "reviewer", kind: "text", label: "Reviewer", read: (section) => section.reviewer },
  ],
  consoleGridWarnings,
);
/** A change to the rows, as the actions make it. */
type SectionsUpdate = (update: (current: readonly DocumentSection[]) => readonly DocumentSection[]) => void;

/**
 * The ids a bulk command acts on: the ticked rows, or every row the query matches except those unticked since. The
 * match is run on the rows as they are now, with the same fields a server would use.
 */
export function targetIds(sections: readonly DocumentSection[], target: GridRecordTarget): ReadonlySet<string> {
  if (target.kind === "rows") return new Set(target.rowIds);
  const matched = matchGridRows(sections, { filter: target.filter, search: target.search, sorting: [] }, SECTION_FIELDS);
  const excluded = new Set(target.excludedRowIds);
  const rows = matched.ok ? matched.value : [];
  return new Set(rows.map(getSectionId).filter((id) => !excluded.has(id)));
}

/** What a bulk action does to the rows: mark the sections done, or remove them. */
export function applyBulkAction(
  sections: readonly DocumentSection[],
  command: GridBulkActionCommand,
): readonly DocumentSection[] {
  const ids = targetIds(sections, command.target);
  if (command.actionId === "delete") return sections.filter((section) => !ids.has(section.id));
  return sections.map((section): DocumentSection => (ids.has(section.id) ? { ...section, status: "Done" } : section));
}

/** A copy of a section under it. */
export function duplicateSection(sections: readonly DocumentSection[], id: string): readonly DocumentSection[] {
  const position = sections.findIndex((section) => section.id === id);
  const original = sections.at(position);
  if (position < 0 || original === undefined) return sections;
  const copy: DocumentSection = {
    ...original,
    id: `${original.id}-copy-${String(sections.length)}`,
    header: `${original.header} (copy)`,
  };
  return [...sections.slice(0, position + 1), copy, ...sections.slice(position + 1)];
}

/** The menu of each row: view it, copy it, or remove it. The actions run in the browser, so they need no port. */
function rowActionsFor(update: SectionsUpdate): readonly RowAction[] {
  return [
    {
      id: "view",
      label: "View",
      icon: <Eye aria-hidden="true" />,
      onSelect: (row): void => {
        toastMessage.info({
          title: `Viewing "${row.getValue<string>("header")}"`,
          description: `Section type: ${row.getValue<string>("type")}`,
        });
      },
    },
    {
      id: "duplicate",
      label: "Duplicate",
      icon: <Copy aria-hidden="true" />,
      onSelect: (row): void => {
        update((current) => duplicateSection(current, row.id));
      },
    },
    {
      id: "delete",
      label: "Delete",
      icon: <Trash2 aria-hidden="true" />,
      destructive: true,
      onSelect: (row): void => {
        update((current) => current.filter((section) => section.id !== row.id));
      },
    },
  ];
}

/** The bulk actions' port: each command changes the rows here, and is applied at once. */
function bulkPortFor(update: SectionsUpdate): GridCommandPort<GridBulkActionCommand> {
  return {
    execute: async (command): Promise<GridCommandResult> => {
      update((current) => applyBulkAction(current, command));
      return gridApplied(command.commandId);
    },
  };
}

/** The grid's id, unique to this table: the browser keeps its saved views under it. */
export const KITCHEN_SINK_GRID_ID = "showcase-kitchen-sink";

/**
 * The records preset: search, sorting, pages, the columns menu, column reordering and resizing, row selection,
 * density and the grid keys; with the two filters, a row menu and two bulk actions; and a View picker and the Export
 * menu (CSV, XLSX, JSON and PDF of this page or the ticked rows). The phone cards come first in the list, so the
 * features listed after them (the row menu, the ticks) wrap the cards too and work inside them.
 */
function featuresFor(update: SectionsUpdate): readonly DataTableFeature[] {
  return [
    mobileCards(),
    savedViews({ gridId: KITCHEN_SINK_GRID_ID }),
    ...recordsPreset({
      mobileCards: false,
      filtering: { columns: { status: STATUS_FILTER_EDITOR, type: TYPE_FILTER_EDITOR } },
      pagination: { pageSizes: SECTION_PAGE_SIZES },
      rowSelection: { rowLabel: (row): string => row.getValue<string>("header") },
      rowActions: {
        actions: rowActionsFor(update),
        rowLabel: (row): string => row.getValue<string>("header"),
        labels: { column: "Section actions" },
      },
      bulkActions: {
        port: bulkPortFor(update),
        actions: [
          { id: "mark-done", label: "Mark done", icon: <CircleCheck aria-hidden="true" /> },
          { id: "delete", label: "Delete", icon: <Trash2 aria-hidden="true" />, destructive: true },
        ],
      },
    }),
    // TODO(#51 follow-up): a local table's export offers this page and the ticked rows, not every matching row: that
    // choice needs a `serverExport`, which answers with a file only.
    exporting({ title: "proposal-sections" }),
  ];
}

/** Every everyday feature at once, over rows the example keeps: edits, copies and deletes change its data. */
export function DataTable29Example(): React.JSX.Element {
  const [sections, setSections] = React.useState<readonly DocumentSection[]>(DOCUMENT_SECTIONS);
  // Built once, on the first render: the table reads its feature list once, and the state setter never changes.
  const [features] = React.useState((): readonly DataTableFeature[] => featuresFor(setSections));

  const handleAdd = React.useCallback((): void => {
    setSections((current) => [
      {
        id: `s-new-${String(current.length + 1)}`,
        header: "Untitled section",
        type: "Narrative",
        status: "In Process",
        target: 0,
        limit: 0,
        reviewer: "",
      },
      ...current,
    ]);
  }, []);

  return (
    <DataTableFrame
      title="Proposal sections"
      description="Search, filter, sort, select and act on rows, save the arrangement as a view, and export it, in one table."
      actions={
        <Button size="sm" onClick={handleAdd}>
          <Plus aria-hidden="true" />
          Add section
        </Button>
      }
    >
      <DataTable
        data={sections}
        columns={SECTION_COLUMN_DEFS}
        getRowId={getSectionId}
        aria-label="Proposal sections"
        features={features}
        initialState={SECTION_FIRST_PAGE}
      />
    </DataTableFrame>
  );
}
