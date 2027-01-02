// The row-action feature (spec §5.8, plan 2.1): row actions, conditional actions and context menus. Each row gets a
// menu button in a trailing actions column ("Actions for Chen"), and the same actions in a context menu on the row,
// opened by a right click, a long press, Shift+F10 or the ContextMenu key. An action can be hidden or dimmed per row.
// It runs in the browser (`onSelect`), or goes to the consumer's `GridCommandPort` as a `GridRowActionCommand`
// (CQRS): applied is announced and the rows are read again; a refusal or a conflict is shown above the table with
// "Try again" or "Reload" (the consumer decides what a conflict means, answer 37).

import type { GridCommandPort, GridRowActionCommand } from "@repo/ui-kit-logic";
import { DataTableRowActionsMenu } from "@repo/ui/components/data-table/actions/data-table-row-actions-menu";
import { DataTableRowActionsProvider } from "@repo/ui/components/data-table/actions/data-table-row-actions-provider";
import { DataTableRowContextMenu } from "@repo/ui/components/data-table/actions/data-table-row-context-menu";
import type { RowData } from "@tanstack/react-table";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { GridColumnDef } from "../../grid-types";
import { newGridCommandId } from "../bulk-actions/grid-command-id";
import { type GridRowLabel, rowIdLabel } from "../row-selection/row-selection-config";
import type { RowAction, RowActionsConfig } from "./row-actions-config";
import { DEFAULT_ROW_ACTIONS_LABELS, type RowActionsLabels } from "./row-actions-labels";

export type { RowAction } from "./row-actions-config";

/** The id of the actions column the feature adds after the consumer's columns. */
export const ROW_ACTIONS_COLUMN_ID = "__actions";

/** How the row-action feature behaves. */
export interface RowActionsOptions {
  /** The actions, in the menus' order. */
  readonly actions: readonly RowAction[];
  /** Where an action without `onSelect` goes, as a `GridRowActionCommand`. */
  readonly port?: GridCommandPort<GridRowActionCommand>;
  /** A row's name in its menu button's accessible name ("Actions for Chen"); the row's id by default. */
  readonly rowLabel?: GridRowLabel;
  /** A new command id; a random UUID by default. */
  readonly newCommandId?: () => string;
  readonly labels?: Partial<RowActionsLabels>;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly rowActions?: RowActionsConfig;
  }
}

/** The trailing column of menu buttons, for any row type. */
function actionsColumn<TData extends RowData>(config: RowActionsConfig): GridColumnDef<TData> {
  return {
    id: ROW_ACTIONS_COLUMN_ID,
    header: () => <span className="sr-only">{config.labels.column}</span>,
    cell: ({ row }) => <DataTableRowActionsMenu row={row} config={config} />,
    enableSorting: false,
    enableHiding: false,
    enableResizing: false,
    enableGlobalFilter: false,
    enableColumnFilter: false,
    size: 48,
    meta: { label: config.labels.column, align: "end" },
  };
}

/** A menu of actions per row, in an actions column and in the row's context menu. */
export function rowActions(options: RowActionsOptions): GridFeature {
  return localisedGridFeature(
    (pack): RowActionsLabels => ({ ...(pack?.rowActions ?? DEFAULT_ROW_ACTIONS_LABELS), ...options.labels }),
    (labels: RowActionsLabels): GridFeature => {
      const config: RowActionsConfig = {
        actions: options.actions,
        port: options.port ?? null,
        rowLabel: options.rowLabel ?? rowIdLabel,
        newCommandId: options.newCommandId ?? newGridCommandId,
        labels,
      };
      return {
        id: "rowActions",
        requires: [],
        tableFeatures: {},
        config: { rowActions: config },
        slots: {
          trailingColumns: <TData extends RowData>(): readonly GridColumnDef<TData>[] => [actionsColumn<TData>(config)],
          wrapRow: (element, row) => <DataTableRowContextMenu element={element} row={row} config={config} />,
          wrapTable: (children, view) => (
            <DataTableRowActionsProvider view={view} config={config}>
              {children}
            </DataTableRowActionsProvider>
          ),
        },
      };
    },
  );
}
