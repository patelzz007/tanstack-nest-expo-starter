// The bulk-action feature (spec §5.8, plan 4.3, answer 56, audit D1). A bar above the table says how many rows are
// selected and offers the consumer's actions. An action is a `GridBulkActionCommand` sent through the consumer's
// `GridCommandPort` (CQRS), and its target comes from the selection model's plan: the picked ids, or every row the
// query matches (its filter and search, its key, the unticked ids and the count). It never comes from the loaded rows,
// so an action on 1,234 matching rows of a 3-row page acts on 1,234 rows. An action on every matching row asks the
// person to confirm the count first. The result is shown where the action was started: applied (announced, the
// selection cleared and the rows read again), rejected (the reason and the rows, with "Try again"), or a conflict
// (with "Reload"; the consumer decides what follows, answer 37).

import { DataTableBulkBar } from "@repo/ui/components/data-table/actions/data-table-bulk-bar";

import { type GridFeature, localisedGridFeature } from "../../grid-feature";
import type { BulkAction, BulkActionsConfig } from "./bulk-actions-config";
import { type BulkActionsLabels, DEFAULT_BULK_ACTIONS_LABELS } from "./bulk-actions-labels";
import { newGridCommandId } from "./grid-command-id";

export type { BulkAction } from "./bulk-actions-config";

/** How the bulk-action feature behaves. */
export interface BulkActionsOptions {
  /** Where the commands go: the server's or the consumer's handler. */
  readonly port: BulkActionsConfig["port"];
  /** The actions, in the bar's order. */
  readonly actions: readonly BulkAction[];
  /** A new command id; a random UUID by default. */
  readonly newCommandId?: () => string;
  readonly labels?: Partial<BulkActionsLabels>;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly bulkActions?: BulkActionsConfig;
  }
}

/** Actions on the selected rows, or on every row the query matches after a count confirmation. */
export function bulkActions(options: BulkActionsOptions): GridFeature {
  return localisedGridFeature(
    (pack): BulkActionsLabels => ({ ...(pack?.bulkActions ?? DEFAULT_BULK_ACTIONS_LABELS), ...options.labels }),
    (labels: BulkActionsLabels): GridFeature => {
      const config: BulkActionsConfig = {
        port: options.port,
        actions: options.actions,
        newCommandId: options.newCommandId ?? newGridCommandId,
        labels,
      };
      return {
        id: "bulkActions",
        requires: ["rowSelection"],
        tableFeatures: {},
        config: { bulkActions: config },
        slots: { aboveTable: (view) => <DataTableBulkBar view={view} config={config} /> },
      };
    },
  );
}
