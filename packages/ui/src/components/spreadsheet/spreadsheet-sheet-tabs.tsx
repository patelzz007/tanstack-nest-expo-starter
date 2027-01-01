"use client";

// The sheet tabs (answer 32): a WAI-ARIA tab list with roving focus (arrow keys move between tabs, mirrored right to
// left; Home and End go to the ends), the active sheet's actions (rename, remove) and Add sheet. Renaming happens in
// place: Enter keeps the name, Escape keeps the old one, and a refused name stays open with the reason announced.

import type { SpreadsheetSheet } from "@repo/ui-kit-logic";
import { Button } from "@repo/ui/components/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@repo/ui/components/dropdown-menu";
import { cn } from "@repo/ui/lib/utils";
import { EllipsisVerticalIcon, PlusIcon } from "lucide-react";
import * as React from "react";

import type { SpreadsheetLabels } from "../../internal/data-grid/features/spreadsheet/spreadsheet-labels";
import type { SpreadsheetController } from "../../internal/data-grid/features/spreadsheet/use-spreadsheet-controller";

/** What the tabs need. */
export interface SpreadsheetSheetTabsProps {
  readonly gridId: string;
  readonly sheets: readonly SpreadsheetSheet[];
  readonly active: SpreadsheetSheet;
  readonly controller: SpreadsheetController;
  readonly labels: SpreadsheetLabels;
  /** Whether sheets may be added, renamed and removed; without it the tabs only switch. */
  readonly editable: boolean;
  readonly direction: "ltr" | "rtl";
}

/** The index a key moves the tab focus to, or `null` for a key the tabs do not use. */
export function sheetTabIndex(key: string, index: number, count: number, direction: "ltr" | "rtl"): number | null {
  const forward = direction === "rtl" ? "ArrowLeft" : "ArrowRight";
  const back = direction === "rtl" ? "ArrowRight" : "ArrowLeft";
  switch (key) {
    case forward:
      return (index + 1) % count;
    case back:
      return (index - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

/** The Spreadsheet's sheet tabs. */
export function SpreadsheetSheetTabs(props: SpreadsheetSheetTabsProps): React.JSX.Element {
  const { gridId, sheets, active, controller, labels, editable, direction } = props;
  const activeSheet = active.id;
  const [renaming, setRenaming] = React.useState<{ readonly sheetId: string; readonly name: string } | null>(null);
  const listRef = React.useRef<HTMLDivElement>(null);

  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const next = sheetTabIndex(event.key, index, sheets.length, direction);
    if (next === null) {
      return;
    }
    event.preventDefault();
    listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]').item(next).focus();
  };

  const onRenameKeyDown = (event: React.KeyboardEvent<HTMLInputElement>, sheetId: string): void => {
    if (event.key === "Enter") {
      event.preventDefault();
      if (controller.renameSheet(sheetId, event.currentTarget.value)) {
        setRenaming(null);
      }
    } else if (event.key === "Escape") {
      setRenaming(null);
    }
  };

  return (
    <div className="flex items-center gap-1">
      <div ref={listRef} role="tablist" aria-label={labels.sheets} className="flex min-w-0 items-center gap-1 overflow-x-auto">
        {sheets.map((sheet, index) =>
          renaming?.sheetId === sheet.id ? (
            <input
              key={sheet.id}
              aria-label={labels.sheetName}
              autoFocus
              value={renaming.name}
              onChange={(event) => setRenaming({ sheetId: sheet.id, name: event.target.value })}
              onKeyDown={(event) => onRenameKeyDown(event, sheet.id)}
              onBlur={() => setRenaming(null)}
              className="h-8 w-32 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-hidden"
            />
          ) : (
            <button
              key={sheet.id}
              type="button"
              role="tab"
              aria-selected={sheet.id === activeSheet}
              aria-controls={gridId}
              tabIndex={sheet.id === activeSheet ? 0 : -1}
              onClick={() => controller.switchSheet(sheet.id)}
              onDoubleClick={() => editable && setRenaming({ sheetId: sheet.id, name: sheet.name })}
              onKeyDown={(event) => onTabKeyDown(event, index)}
              className={cn(
                "h-8 rounded-md px-3 text-sm whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-hidden motion-safe:transition-colors",
                sheet.id === activeSheet ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {sheet.name}
            </button>
          ),
        )}
      </div>
      {editable ? (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={labels.sheetActions(active.name)} />}>
              <EllipsisVerticalIcon aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onClick={() => setRenaming({ sheetId: active.id, name: active.name })}>
                {labels.renameSheet}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => controller.removeSheet(active.id)}>{labels.removeSheet}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={labels.addSheet}
            title={labels.addSheet}
            onClick={controller.addSheet}
          >
            <PlusIcon aria-hidden="true" />
          </Button>
        </>
      ) : null}
    </div>
  );
}
