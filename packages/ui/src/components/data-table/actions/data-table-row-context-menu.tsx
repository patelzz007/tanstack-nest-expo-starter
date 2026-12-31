"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// A row's context menu (spec §5.8): the same actions as its menu button, opened by a right click or a long press on
// the row. The row's own `<tr>` is the trigger (Base UI's `render`), so no element is added to the table. From the
// keyboard, Shift+F10 or the ContextMenu key on anything focused in the row opens it at that element: browsers do not
// all turn those keys into a `contextmenu` event, so the row sends one itself. Text in the row stays selectable.

import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@repo/ui/components/context-menu";
import {
  type RowAction,
  type RowActionsConfig,
  visibleRowActions,
} from "@repo/ui/internal/data-grid/features/row-actions/row-actions-config";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Row, RowData } from "@tanstack/react-table";
import type * as React from "react";

import { useRowActionRunner } from "./data-table-row-actions-provider";

/** The element a key went to, or `fallback` when it was not an element. */
export function elementOf(target: EventTarget, fallback: Element): Element {
  return target instanceof Element ? target : fallback;
}

/** Whether a key asks for the context menu: Shift+F10 or the ContextMenu key. */
export function isContextMenuKey(event: { readonly key: string; readonly shiftKey: boolean }): boolean {
  return event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey);
}

/** Opens the row's context menu at the focused element, as a right click there would. */
function openFromKeyboard(event: React.KeyboardEvent<Element>): void {
  if (!isContextMenuKey(event)) return;
  event.preventDefault();
  const origin = elementOf(event.target, event.currentTarget);
  const rect = origin.getBoundingClientRect();
  origin.dispatchEvent(
    new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
    }),
  );
}

/** The props of `DataTableRowContextMenu`. */
export interface DataTableRowContextMenuProps<TData extends RowData> {
  /** The row's `<tr>`, which becomes the trigger. */
  readonly element: React.ReactElement;
  readonly row: Row<GridTableFeatures, TData>;
  readonly config: RowActionsConfig;
}

/** The row with its actions in a context menu; the row as it is when it offers none. */
export function DataTableRowContextMenu<TData extends RowData>({
  element,
  row,
  config,
}: DataTableRowContextMenuProps<TData>): React.ReactElement {
  const runner = useRowActionRunner();
  const actions = visibleRowActions(config, row);
  if (actions.length === 0) return element;
  const busy = runner.isRunning(row.id);
  return (
    <ContextMenu>
      <ContextMenuTrigger render={element} className="select-text" onKeyDown={openFromKeyboard} />
      <ContextMenuContent aria-label={config.labels.menu(config.rowLabel(row))} className="w-48">
        {actions.map((action: RowAction): React.JSX.Element => (
          <ContextMenuItem
            key={action.id}
            variant={action.destructive === true ? "destructive" : "default"}
            disabled={busy || (action.disabled?.(row) ?? false)}
            onClick={(): void => runner.run(action, row)}
          >
            <span aria-hidden="true" className="inline-flex empty:hidden">
              {action.icon}
            </span>
            {action.label}
          </ContextMenuItem>
        ))}
      </ContextMenuContent>
    </ContextMenu>
  );
}
