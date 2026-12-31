// What the row-action feature tells its parts. Kept apart from the feature function, so the menus and the feature
// import it without importing each other.

import type { GridCommandPort, GridRowActionCommand } from "@repo/ui-kit-logic";
import type { Row, RowData } from "@tanstack/react-table";
import type * as React from "react";

import type { GridTableFeatures } from "../../grid-types";
import type { GridRowLabel, GridRowPredicate } from "../row-selection/row-selection-config";
import type { RowActionsLabels } from "./row-actions-labels";

/** One action on one row, in its menu and its context menu. */
export interface RowAction {
  /** The command's `actionId`. */
  readonly id: string;
  readonly label: string;
  /** An icon before the label, such as `<PencilIcon />`; hidden from assistive technology. */
  readonly icon?: React.ReactNode;
  /** Whether the action destroys data: its item is styled as dangerous. */
  readonly destructive?: boolean;
  /** Whether the row offers the action at all; every row by default. */
  readonly visible?: GridRowPredicate;
  /** Whether the row offers the action dimmed, such as "Archive" on an archived row; never by default. */
  readonly disabled?: GridRowPredicate;
  /** What the action does in the browser, such as opening an editor. Without it the action goes to the port. */
  readonly onSelect?: <TData extends RowData>(row: Row<GridTableFeatures, TData>) => void;
}

/** What the row-action feature tells its parts. */
export interface RowActionsConfig {
  readonly actions: readonly RowAction[];
  readonly port: GridCommandPort<GridRowActionCommand> | null;
  readonly rowLabel: GridRowLabel;
  readonly newCommandId: () => string;
  readonly labels: RowActionsLabels;
}

/** The actions `row` offers, in order. */
export function visibleRowActions<TData extends RowData>(
  config: RowActionsConfig,
  row: Row<GridTableFeatures, TData>,
): readonly RowAction[] {
  return config.actions.filter((action: RowAction): boolean => action.visible?.(row) ?? true);
}
