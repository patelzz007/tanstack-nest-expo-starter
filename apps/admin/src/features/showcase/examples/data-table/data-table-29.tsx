// The DataTable kitchen sink: every everyday feature at once, as the dashboard home page shows it.
//
// This file is the SMART layer. It owns the columns, the filters, the actions and every string; the rows are the
// API's (#51: it sorts, filters, searches and pages them, and carries out every change). `DataTable` stays dumb: it is
// told everything through its features and knows nothing about proposals.

import { Button } from "@repo/ui/components/button";
import {
  DataTable,
  exporting,
  recordsPreset,
  savedViews,
  type DataTableFeature,
  type GridBulkActionCommand,
  type GridCommandPort,
  type GridQueryPort,
  type GridRowActionCommand,
  mobileCards,
  type RowAction,
} from "@repo/ui/components/data-table";
import { toastMessage } from "@repo/ui/components/toast";
import { CircleCheck, Copy, Eye, Plus, Trash2 } from "lucide-react";
import * as React from "react";

import type { ShowcaseRowWrite } from "@/features/showcase/application/showcase-dataset-source";

import { type RowChangesCommand, servedRowActionPort, useRowChanges } from "./data-table-extra-shared";
import { DataTableFrame } from "./data-table-frame";
import {
  getSectionId,
  SECTION_COLUMN_DEFS,
  SECTION_FIRST_PAGE,
  SECTION_PAGE_SIZES,
  STATUS_FILTER_EDITOR,
  TYPE_FILTER_EDITOR,
  type DocumentSection,
  useSectionsSource,
} from "./data-table-sample";
import { sectionActionWrites, sectionBulkPort } from "./data-table-section-writes";

/** The API's twenty sections, this example's own copy: its writes change no other example's rows. */
export const KITCHEN_SINK_DATASET = "document-sections-kitchen-sink";

/** The section "Add section" adds, at the top (the API puts it first): untitled, in progress, with nothing planned yet. */
export const NEW_SECTION: ShowcaseRowWrite = {
  kind: "add",
  datasetId: KITCHEN_SINK_DATASET,
  values: { header: "Untitled section", type: "Narrative", status: "In Process", target: 0, limit: 0, reviewer: "" },
  draftId: "new-section",
  afterRowId: null,
};

/** The menu of each row: view it (in the browser), or copy or remove it (by the API, through `port`). */
function rowActionsOf(): readonly RowAction[] {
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
    { id: "duplicate", label: "Duplicate", icon: <Copy aria-hidden="true" /> },
    { id: "delete", label: "Delete", icon: <Trash2 aria-hidden="true" />, destructive: true },
  ];
}

/** The row menu's port: each action reads its section from the API again, then copies or removes it there. */
function rowPortOf(
  source: GridQueryPort<DocumentSection>,
  changes: GridCommandPort<RowChangesCommand>,
): GridCommandPort<GridRowActionCommand> {
  return servedRowActionPort({
    source,
    changes,
    idOf: getSectionId,
    plan: (section, command) => sectionActionWrites(KITCHEN_SINK_DATASET, section, command),
  });
}

/** The grid's id, unique to this table: the browser keeps its saved views under it. */
export const KITCHEN_SINK_GRID_ID = "showcase-kitchen-sink";

/**
 * The records preset: search, sorting, pages, the columns menu, column reordering and resizing, row selection,
 * density and the grid keys; with the two filters, a row menu and two bulk actions; and a View picker and the Export
 * menu (CSV, XLSX, JSON and PDF of this page or the ticked rows). The phone cards come first in the list, so the
 * features listed after them (the row menu, the ticks) wrap the cards too and work inside them.
 */
function featuresFor(
  rows: GridCommandPort<GridRowActionCommand>,
  bulk: GridCommandPort<GridBulkActionCommand>,
): readonly DataTableFeature[] {
  return [
    mobileCards(),
    savedViews({ gridId: KITCHEN_SINK_GRID_ID }),
    ...recordsPreset({
      mobileCards: false,
      filtering: { columns: { status: STATUS_FILTER_EDITOR, type: TYPE_FILTER_EDITOR } },
      pagination: { pageSizes: SECTION_PAGE_SIZES },
      rowSelection: { rowLabel: (row): string => row.getValue<string>("header") },
      rowActions: {
        actions: rowActionsOf(),
        port: rows,
        rowLabel: (row): string => row.getValue<string>("header"),
        labels: { column: "Section actions" },
      },
      bulkActions: {
        port: bulk,
        actions: [
          { id: "mark-done", label: "Mark done", icon: <CircleCheck aria-hidden="true" /> },
          { id: "delete", label: "Delete", icon: <Trash2 aria-hidden="true" />, destructive: true },
        ],
      },
    }),
    // TODO(#51 follow-up): this export offers this page and the ticked rows, not every matching row: that
    // choice needs a `serverExport`, which answers with a file only.
    exporting({ title: "proposal-sections" }),
  ];
}

/** Every everyday feature at once, over the API's rows: copies, deletes, bulk changes and added sections are its writes. */
export function DataTable29Example(): React.JSX.Element {
  const source = useSectionsSource(KITCHEN_SINK_DATASET);
  const changes = useRowChanges();
  const features = React.useMemo(
    (): readonly DataTableFeature[] =>
      featuresFor(rowPortOf(source, changes), sectionBulkPort(KITCHEN_SINK_DATASET, source, changes)),
    [source, changes],
  );

  const handleAdd = React.useCallback((): void => {
    void changes.execute({ type: "showcase.change-rows", commandId: crypto.randomUUID(), changes: [NEW_SECTION] }, {});
  }, [changes]);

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
        source={source}
        columns={SECTION_COLUMN_DEFS}
        getRowId={getSectionId}
        aria-label="Proposal sections"
        features={features}
        initialState={SECTION_FIRST_PAGE}
      />
    </DataTableFrame>
  );
}
