"use client";
"use no memo";
// ADR-0037: this module reads TanStack's table, which changes in place.

// Undo and Redo in the toolbar (spec §5.7), beside the shortcuts: a shortcut nobody can see is one few people find
// (rule 51), and a touch screen has none. Each button names the step it takes back or again in its tooltip, with the
// platform's shortcut, and is disabled when there is nothing to take.

import type { GridEditCell, GridPlatform } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { Kbd } from "@repo/ui/components/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@repo/ui/components/tooltip";
import { webGridPlatform } from "@repo/ui/internal/data-grid/adapters/platform/web-grid-platform";
import type { GridEditingState } from "@repo/ui/internal/data-grid/features/editing/editing-state";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { RowData } from "@tanstack/react-table";
import { Redo2Icon, Undo2Icon } from "lucide-react";
import * as React from "react";

import type { GridRowLabel } from "../rows/row-label";
import { useGridTableStore } from "../rows/table-store";
import { type DataTableEditingContext, type DataTableEditingVoice, redoCellEdit, undoCellEdit } from "./edit-controller";
import { editNamesOf } from "./edit-target";

/** Nothing to hear: the platform does not change while the page is open. */
function subscribeNever(): () => void {
  return (): void => undefined;
}

/** The platform's keyboard convention, "other" on the server and while hydrating, so the markup matches. */
function useSyncPlatform(): GridPlatform {
  return React.useSyncExternalStore(subscribeNever, webGridPlatform.platform, (): GridPlatform => "other");
}

/** The props of `DataTableEditHistory`. */
export interface DataTableEditHistoryProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly editing: DataTableEditingContext;
  readonly rowLabel: GridRowLabel;
}

/** One of the two buttons, with its tooltip and shortcut. */
function HistoryButton(props: {
  readonly label: string;
  readonly detail: string | null;
  /** The keys, as `aria-keyshortcuts` names them and as the tooltip shows them. */
  readonly shortcut: { readonly aria: string; readonly shown: string };
  readonly icon: React.ReactNode;
  readonly onClick: () => void;
}): React.JSX.Element {
  const { label, detail, shortcut, icon, onClick } = props;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label={label}
            aria-keyshortcuts={shortcut.aria}
            disabled={detail === null}
            onClick={onClick}
          />
        }
      >
        {icon}
      </TooltipTrigger>
      <TooltipContent className="flex items-center gap-2">
        <span>{detail ?? label}</span>
        <Kbd>{shortcut.shown}</Kbd>
      </TooltipContent>
    </Tooltip>
  );
}

/** Undo and Redo buttons for the table's edits. */
export function DataTableEditHistory<TData extends RowData>({
  view,
  editing,
  rowLabel,
}: DataTableEditHistoryProps<TData>): React.JSX.Element {
  const state: GridEditingState = useGridTableStore(editing.store);
  const { table, runtime } = view;
  const voice: DataTableEditingVoice = {
    announce: runtime.announce,
    names: (cell: GridEditCell) => editNamesOf(table, rowLabel, cell),
  };
  const mac = useSyncPlatform() === "mac";
  const last = state.history.past.at(-1);
  const next = state.history.future.at(-1);
  /** What the step on `cell` is called in a tooltip. */
  const stepOf = (cell: GridEditCell | undefined, say: (column: string, row: string) => string): string | null => {
    if (cell === undefined) return null;
    const names = editNamesOf(table, rowLabel, cell);
    return say(names.column, names.row);
  };
  return (
    <div data-slot="data-table-edit-history" className="flex items-center gap-1">
      <HistoryButton
        label={editing.labels.undo}
        detail={stepOf(last?.cell, editing.labels.undoStep)}
        shortcut={mac ? { aria: "Meta+Z", shown: "⌘Z" } : { aria: "Control+Z", shown: "Ctrl+Z" }}
        icon={<Undo2Icon aria-hidden="true" className="rtl:-scale-x-100" />}
        onClick={(): void => undoCellEdit(editing, voice)}
      />
      <HistoryButton
        label={editing.labels.redo}
        detail={stepOf(next?.cell, editing.labels.redoStep)}
        shortcut={mac ? { aria: "Meta+Shift+Z", shown: "⇧⌘Z" } : { aria: "Control+Y Control+Shift+Z", shown: "Ctrl+Y" }}
        icon={<Redo2Icon aria-hidden="true" className="rtl:-scale-x-100" />}
        onClick={(): void => redoCellEdit(editing, voice)}
      />
    </div>
  );
}
