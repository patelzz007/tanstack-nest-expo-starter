"use client";

// ============================================
// data-table-cells/action/action-cell.tsx — contextual actions on one row
// ============================================
// The renderer only offers the actions and calls back; what an action does (a command, a dialog, a navigation) is the
// consumer's. A click never reaches the row, so a clickable row does not also open.

import { Button } from "@repo/ui/components/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@repo/ui/components/dropdown-menu";
import { useUiKitLabels } from "@repo/ui/components/ui-kit-labels-provider";
import { cn } from "cn";
import { MoreHorizontal, type LucideIcon } from "lucide-react";
import * as React from "react";

import { useDataTableCellFormat } from "../shared/cell-format-context";
import { DEFAULT_DATA_TABLE_CELL_LABELS } from "../shared/cell-labels";
import { CELL_ICON_CLASS } from "../shared/cell-style";
import type { DataTableCellProps } from "../shared/cell-types";

/** One action a cell offers. */
export interface DataTableCellAction<TRow> {
  /** Unique within the cell. */
  readonly id: string;
  /** The words of the action: the button's text, or the accessible name of an icon button. */
  readonly label: string;
  readonly icon?: LucideIcon | undefined;
  /** `destructive` marks a dangerous action. */
  readonly tone?: "default" | "destructive" | undefined;
  /** Whether the action applies to this row; an unavailable action is left out. Default: always. */
  readonly isAvailable?: ((row: TRow) => boolean) | undefined;
  readonly onSelect: (row: TRow) => void;
}

/** The actions of a cell, and how many show as buttons before the rest go into a menu. */
export interface ActionCellConfig<TRow> {
  readonly actions: readonly DataTableCellAction<TRow>[];
  /** Buttons shown before the "More actions" menu. Default 1; `0` puts every action in the menu. */
  readonly inline?: number | undefined;
}

/** The default number of actions shown as buttons. */
const DEFAULT_INLINE_ACTIONS = 1;

/** Stops a click inside the cell from reaching the row. */
function stopAtCell(event: React.SyntheticEvent): void {
  event.stopPropagation();
}

/**
 * Contextual actions (spec §5.9 "Action: contextual interaction"): the first `inline` available actions as buttons
 * (an icon button is named by its label), the rest in a menu named "More actions".
 */
export function ActionCell<TRow>({
  row,
  config,
  density,
  className,
}: DataTableCellProps<TRow, ActionCellConfig<TRow>>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  const labels = useUiKitLabels("dataTableCells", DEFAULT_DATA_TABLE_CELL_LABELS);
  const available = config.actions.filter((action) => action.isAvailable?.(row) ?? true);
  const inlineCount = Math.max(0, config.inline ?? DEFAULT_INLINE_ACTIONS);
  const buttons = available.slice(0, inlineCount);
  const menu = available.slice(inlineCount);
  const iconClass = CELL_ICON_CLASS[format.density];
  const buttonSize = format.density === "spacious" ? "sm" : "xs";
  const iconButtonSize = format.density === "spacious" ? "icon-sm" : "icon-xs";
  return (
    <span
      data-slot="cell-actions"
      className={cn("inline-flex items-center gap-1", className)}
      onClick={stopAtCell}
      onKeyDown={stopAtCell}
    >
      {buttons.map((action) => {
        const Icon = action.icon;
        return (
          <Button
            key={action.id}
            data-action={action.id}
            variant={action.tone === "destructive" ? "destructive" : "ghost"}
            size={Icon === undefined ? buttonSize : iconButtonSize}
            aria-label={Icon === undefined ? undefined : action.label}
            onClick={(): void => {
              action.onSelect(row);
            }}
          >
            {Icon === undefined ? action.label : <Icon className={iconClass} aria-hidden="true" />}
          </Button>
        );
      })}
      {menu.length === 0 ? null : (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size={iconButtonSize} aria-label={labels.moreActions} />}>
            <MoreHorizontal className={iconClass} aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {menu.map((action) => {
              const Icon = action.icon;
              return (
                <DropdownMenuItem
                  key={action.id}
                  data-action={action.id}
                  variant={action.tone === "destructive" ? "destructive" : "default"}
                  onClick={(): void => {
                    action.onSelect(row);
                  }}
                >
                  {Icon === undefined ? null : <Icon aria-hidden="true" />}
                  {action.label}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </span>
  );
}
