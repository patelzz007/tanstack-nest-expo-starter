// The draft rows feature (spec §5.8 "draft rows", "row creation"; Phase 4.4). "Add row" starts a client-only draft;
// the person fills it in with the consumer's editor and saves it as a `GridRowCreateCommand` through the consumer's
// `GridCommandPort` (CQRS: the command says what to create, the handler answers applied, rejected or conflict, and
// the grid reads its rows again). Drafts are the feature's own state for each table, never a grid slice.
//
// The engine has no way to add rows to TanStack's data, so the drafts sit in a list above the table rather than in
// its first rows, and use the consumer's editor rather than the table's cells.

import type { GridCommandPort, GridRowCreateCommand } from "@repo/ui-kit-logic";
import {
  type DataTableDraftsContext,
  DataTableAddRow,
  DataTableDrafts,
} from "@repo/ui/components/data-table/rows/draft-rows/data-table-drafts";
import { createGridTableStores } from "@repo/ui/components/data-table/rows/table-store";
import type { RowData } from "@tanstack/react-table";
import type * as React from "react";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridView } from "../../grid-runtime";
import { newGridCommandId } from "../bulk-actions/grid-command-id";
import { DEFAULT_DRAFT_ROWS_LABELS, type DraftRowsLabels } from "./draft-rows-labels";
import { type GridDraftsState, noGridDrafts } from "./draft-rows-state";

/** How the draft rows behave. */
export interface DraftRowsOptions<TRow> {
  /** Where a saved draft goes, as a `row.create` command. */
  readonly port: GridCommandPort<GridRowCreateCommand<TRow>>;
  /** A new draft's starting values. */
  readonly createDraft: () => TRow;
  /** The fields of a draft; `change` replaces its values. Give each field a label. */
  readonly renderEditor: (draft: TRow, change: (next: TRow) => void) => React.ReactNode;
  /** A new command's id; a random UUID by default. */
  readonly newCommandId?: () => string;
  readonly labels?: Partial<DraftRowsLabels>;
}

/** New rows started in the toolbar, filled in above the table, and saved or discarded one by one. */
export function draftRows<TRow>(options: DraftRowsOptions<TRow>): GridFeature {
  const stores = createGridTableStores<GridDraftsState<TRow>>(noGridDrafts);
  return localisedGridFeature(
    (pack): DraftRowsLabels => ({ ...(pack?.draftRows ?? DEFAULT_DRAFT_ROWS_LABELS), ...options.labels }),
    (labels: DraftRowsLabels): GridFeature => {
      /** What the draft parts of the table in `view` share. */
      const contextOf = <TData extends RowData>(view: GridView<TData>): DataTableDraftsContext<TRow> => ({
        store: stores.of(view.table.store),
        port: options.port,
        createDraft: options.createDraft,
        renderEditor: options.renderEditor,
        newCommandId: options.newCommandId ?? newGridCommandId,
        labels,
        runtime: view.runtime,
      });
      return {
        id: "draftRows",
        requires: [],
        tableFeatures: {},
        slots: {
          toolbarEnd: (view) => <DataTableAddRow context={contextOf(view)} />,
          aboveTable: (view) => <DataTableDrafts context={contextOf(view)} />,
        },
      };
    },
  );
}
