"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// A row's menu of actions, in the trailing actions column (spec §5.8). Its button is named for the row ("Actions for
// Chen"); the menu lists the actions the row offers, dimmed where the row does not allow one, and a destructive action
// in the destructive tone. Base UI's menu gives the keyboard: Enter, Space or the arrows open it, the arrows move, Enter
// chooses, Escape closes and focus returns to the button. While the row's command runs the button is busy.

import { Button } from "@repo/ui/components/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@repo/ui/components/dropdown-menu";
import { Spinner } from "@repo/ui/components/spinner";
import {
  type RowAction,
  type RowActionsConfig,
  visibleRowActions,
} from "@repo/ui/internal/data-grid/features/row-actions/row-actions-config";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Row, RowData } from "@tanstack/react-table";
import { EllipsisIcon } from "lucide-react";
import type * as React from "react";

import { useRowActionRunner } from "./data-table-row-actions-provider";

/** The props of `DataTableRowActionsMenu`. */
export interface DataTableRowActionsMenuProps<TData extends RowData> {
  readonly row: Row<GridTableFeatures, TData>;
  readonly config: RowActionsConfig;
}

/** The menu button of one row; nothing when the row offers no action. */
export function DataTableRowActionsMenu<TData extends RowData>({
  row,
  config,
}: DataTableRowActionsMenuProps<TData>): React.JSX.Element | null {
  const runner = useRowActionRunner();
  const actions = visibleRowActions(config, row);
  if (actions.length === 0) return null;
  const busy = runner.isRunning(row.id);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        data-slot="data-table-row-actions"
        render={
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={config.labels.menu(config.rowLabel(row))}
            aria-busy={busy || undefined}
            focusableWhenDisabled
            disabled={busy}
          />
        }
      >
        {busy ? <Spinner aria-hidden size="sm" /> : <EllipsisIcon aria-hidden="true" />}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {actions.map((action: RowAction): React.JSX.Element => (
          <DropdownMenuItem
            key={action.id}
            variant={action.destructive === true ? "destructive" : "default"}
            disabled={action.disabled?.(row) ?? false}
            onClick={(): void => runner.run(action, row)}
          >
            <span aria-hidden="true" className="inline-flex empty:hidden">
              {action.icon}
            </span>
            {action.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
