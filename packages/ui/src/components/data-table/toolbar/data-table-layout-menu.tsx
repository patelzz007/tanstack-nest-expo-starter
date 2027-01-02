"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The toolbar's Layout menu (spec §5.4 "column layout presets", "reset layout"). The presets are a radio group, the one
// the table shows now ticked; "Reset layout" puts the four layout slices back as they were when the table mounted,
// and is disabled while nothing changed. Both change many columns at once, away from the menu, so each is announced.
// With `columnSizing()` on, the menu also fits every column to its content and resets every width, the same commands
// as each column menu's, where a reader looking for the table's layout finds them.

import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import type { ColumnLayoutLabels } from "@repo/ui/internal/data-grid/features/column-layout/column-layout-labels";
import {
  columnLayoutOf,
  GRID_COLUMN_LAYOUT_KEYS,
  type GridColumnLayout,
  type GridColumnLayoutKey,
  type GridLayoutPreset,
  hasLayout,
} from "@repo/ui/internal/data-grid/features/column-layout/column-layout-state";
import type { ColumnSizingConfig } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing";
import {
  fitAllGridColumns,
  resetAllGridColumnWidths,
} from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-actions";
import type { GridRuntime, GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { RowData } from "@tanstack/react-table";
import { LayoutTemplateIcon, ListRestartIcon, MoveHorizontalIcon, RotateCcwIcon } from "lucide-react";
import * as React from "react";

/** The props of `DataTableLayoutMenu`. */
export interface DataTableLayoutMenuProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly presets: readonly GridLayoutPreset[];
  readonly labels: ColumnLayoutLabels;
}

/** Writes the slices a layout names, as a person's change. */
function writeLayout(runtime: GridRuntime, layout: Partial<GridColumnLayout>): void {
  for (const key of GRID_COLUMN_LAYOUT_KEYS) writeSlice(runtime, layout, key);
}

/** Writes one slice of a layout, when the layout names it. */
function writeSlice(runtime: GridRuntime, layout: Partial<GridColumnLayout>, key: GridColumnLayoutKey): void {
  switch (key) {
    case "columnVisibility":
      if (layout.columnVisibility !== undefined) runtime.update(key, { ...layout.columnVisibility }, "user");
      return;
    case "columnOrder":
      if (layout.columnOrder !== undefined) runtime.update(key, [...layout.columnOrder], "user");
      return;
    case "columnSizing":
      if (layout.columnSizing !== undefined) runtime.update(key, { ...layout.columnSizing }, "user");
      return;
    case "columnPinning":
      if (layout.columnPinning !== undefined) {
        runtime.update(key, { start: [...layout.columnPinning.start], end: [...layout.columnPinning.end] }, "user");
      }
  }
}

/** The commands on every column's width: fit them all to their content, and reset them all. */
function LayoutWidthItems<TData extends RowData>({
  view,
  sizing,
}: {
  readonly view: GridView<TData>;
  readonly sizing: ColumnSizingConfig;
}): React.JSX.Element {
  const { table, runtime } = view;
  const { labels, bounds } = sizing;
  /** Fits every visible column and says how many. */
  const fitAll = (event: React.MouseEvent<HTMLElement>): void => {
    const widths = fitAllGridColumns(event.currentTarget.ownerDocument, runtime.id, table, bounds);
    if (widths.size > 0) runtime.announce(labels.autoSizedAll(widths.size));
  };
  /** Forgets every width set and says so. */
  const resetAll = (): void => {
    resetAllGridColumnWidths(table);
    runtime.announce(labels.allReset);
  };
  return (
    <>
      <DropdownMenuItem onClick={fitAll}>
        <MoveHorizontalIcon aria-hidden />
        {labels.autoSizeAll}
      </DropdownMenuItem>
      <DropdownMenuItem disabled={Object.keys(runtime.state.columnSizing).length === 0} onClick={resetAll}>
        <ListRestartIcon aria-hidden />
        {labels.resetAll}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
    </>
  );
}

/** A toolbar menu of layout presets and a reset to the table's first layout. */
export function DataTableLayoutMenu<TData extends RowData>({
  view,
  presets,
  labels,
}: DataTableLayoutMenuProps<TData>): React.JSX.Element {
  const { runtime } = view;
  // The layout the table mounted with: a reset's target.
  const [initial] = React.useState((): GridColumnLayout => columnLayoutOf(runtime.state));
  const current = columnLayoutOf(runtime.state);
  const active = presets.find((preset: GridLayoutPreset): boolean => hasLayout(current, preset.layout));
  const changed = !hasLayout(current, initial);
  const sizing = runtime.config.columnSizing;

  /** Applies a preset and says so. */
  const apply = (preset: GridLayoutPreset): void => {
    writeLayout(runtime, preset.layout);
    runtime.announce(labels.applied(preset.label));
  };

  /** Puts the first layout back and says so. */
  const reset = (): void => {
    writeLayout(runtime, initial);
    runtime.announce(labels.resetDone);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger data-slot="data-table-layout-menu" render={<Button variant="outline" size="sm" />}>
        <LayoutTemplateIcon aria-hidden />
        {labels.trigger}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {presets.length === 0 ? null : (
          <>
            <DropdownMenuGroup>
              <DropdownMenuLabel>{labels.presets}</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={active?.id ?? null}>
                {presets.map((preset: GridLayoutPreset): React.JSX.Element => (
                  <DropdownMenuRadioItem key={preset.id} value={preset.id} closeOnClick onClick={(): void => apply(preset)}>
                    <span className="truncate">{preset.label}</span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}
        {sizing === undefined ? null : <LayoutWidthItems view={view} sizing={sizing} />}
        <DropdownMenuItem disabled={!changed} onClick={reset}>
          <RotateCcwIcon aria-hidden />
          {labels.reset}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
