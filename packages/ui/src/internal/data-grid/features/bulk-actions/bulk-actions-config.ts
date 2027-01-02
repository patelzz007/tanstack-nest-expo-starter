// What the bulk-action feature tells its bar. Kept apart from the feature function, so the bar and the feature import
// it without importing each other.

import type { GridBulkActionCommand, GridCommandPort, GridRecordTarget } from "@repo/ui-kit-logic";
import type * as React from "react";

import type { BulkActionsLabels } from "./bulk-actions-labels";

/** When a bulk action asks the person to confirm. */
export type BulkActionConfirm = "always" | "all-matching";

/** One action on the selected rows. */
export interface BulkAction {
  /** The command's `actionId`. */
  readonly id: string;
  readonly label: string;
  /** An icon before the label, such as `<ArchiveIcon />`; hidden from assistive technology. */
  readonly icon?: React.ReactNode;
  /** Whether the action destroys data: its button and confirmation are styled as dangerous. */
  readonly destructive?: boolean;
  /**
   * When the person confirms first: `"always"`, or only on every matching row (`"all-matching"`, whose count may be far
   * more than the page shows). A destructive action confirms always by default, any other on every matching row.
   */
  readonly confirm?: BulkActionConfirm;
  /** Whether the action can run on this target, such as "merge needs two rows"; always by default. */
  readonly enabled?: (target: GridRecordTarget) => boolean;
}

/** What the bulk-action feature tells its bar. */
export interface BulkActionsConfig {
  readonly port: GridCommandPort<GridBulkActionCommand>;
  readonly actions: readonly BulkAction[];
  readonly newCommandId: () => string;
  readonly labels: BulkActionsLabels;
}

declare module "../../grid-types" {
  interface GridFeatureConfig {
    readonly bulkActions?: BulkActionsConfig;
  }
}

/** When `action` asks to confirm: as it says, else always for a destructive action and on every matching row otherwise. */
export function bulkActionConfirmOf(action: BulkAction): BulkActionConfirm {
  return action.confirm ?? (action.destructive === true ? "always" : "all-matching");
}
