"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The field behind the column menu's "Set width…" (spec §5.4): an exact width, typed, stepped with the buttons or the
// arrow keys (Shift for the large step), or scrubbed by dragging the label. It opens beside the header, with the
// width in the field and the focus on it. The column follows the field as it changes, so the reader sees the width
// before keeping it (rule 51: feedback before commitment). Apply, or Enter, keeps it and says so; Cancel, Escape or a
// press outside put the column back as it was. Focus returns to the header's menu button, where the reader started.
// Its edge lines up with the column's moving edge, whose line stays strong while the field is open.

import { Button } from "@repo/ui/components/button";
import {
  NumberField,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
  NumberFieldScrubArea,
} from "@repo/ui/components/number-field";
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle } from "@repo/ui/components/popover";
import {
  type GridColumnBounds,
  gridColumnBounds,
  gridHeaderMenuButtonOf,
  setGridColumnWidths,
} from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-actions";
import type { ColumnSizingLabels } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-labels";
import { clampGridColumnSize, type GridResizeSteps } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-math";
import { gridColumnLabel } from "@repo/ui/internal/data-grid/grid-columns";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Column, RowData } from "@tanstack/react-table";
import * as React from "react";

/** The props of `DataTableSetWidthPopover`. */
export interface DataTableSetWidthPopoverProps<TData extends RowData> {
  readonly column: Column<GridTableFeatures, TData>;
  readonly view: GridView<TData>;
  readonly labels: ColumnSizingLabels;
  readonly bounds: GridColumnBounds;
  readonly steps: GridResizeSteps;
  /** Which end of the handle the field lines up with, so its edge meets the column's moving edge. */
  readonly align: "start" | "end";
  /** The column's resize handle, which the field opens below. */
  readonly anchor: React.RefObject<HTMLElement | null>;
  /** Called once the field is done, kept or put back. */
  readonly onClose: () => void;
}

/** A field that sets one column's width, previewed as it changes. */
export function DataTableSetWidthPopover<TData extends RowData>(props: DataTableSetWidthPopoverProps<TData>): React.JSX.Element {
  const { column, view, labels, bounds, steps, align, anchor, onClose } = props;
  const { table, runtime } = view;
  const label = gridColumnLabel(column);
  const limits = gridColumnBounds(column, bounds);
  const min = Math.round(limits.minSize);
  const max = Math.round(limits.maxSize);
  // What the column had before the field opened: its own width, or none (its default), to put back on a cancel.
  const [before] = React.useState((): number | undefined => {
    const sizing = runtime.state.columnSizing;
    return Object.hasOwn(sizing, column.id) ? sizing[column.id] : undefined;
  });
  const [value, setValue] = React.useState<number | null>((): number => Math.round(column.getSize()));
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  /** Shows a width on the column at once, inside its bounds. */
  const preview = (next: number | null): void => {
    setValue(next);
    if (next !== null) setGridColumnWidths(table, new Map([[column.id, clampGridColumnSize(next, limits)]]));
  };

  /** Sends focus back to the header's menu button, where the reader started, and closes. */
  const finish = (): void => {
    gridHeaderMenuButtonOf(anchor.current)?.focus();
    onClose();
  };

  /** Puts the column back as it was and closes. */
  const cancel = (): void => {
    table.setColumnSizing((old) => {
      const rest = Object.fromEntries(Object.entries(old).filter(([id]) => id !== column.id));
      return before === undefined ? rest : { ...rest, [column.id]: before };
    });
    finish();
  };

  /** Keeps the width, says so and closes; an empty field keeps the column as it is. */
  const apply = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (value === null) {
      cancel();
      return;
    }
    const width = clampGridColumnSize(value, limits);
    setGridColumnWidths(table, new Map([[column.id, width]]));
    runtime.announce(labels.resized(label, Math.round(width)));
    finish();
  };

  return (
    // Open while mounted: the only change Base UI reports is a dismissal (Escape, a press outside), which cancels.
    <Popover open onOpenChange={cancel}>
      <PopoverContent
        anchor={anchor}
        side="bottom"
        align={align}
        className="w-64"
        data-slot="data-table-set-width"
        initialFocus={inputRef}
      >
        <PopoverHeader>
          <PopoverTitle>{labels.setWidthTitle(label)}</PopoverTitle>
          <PopoverDescription>{labels.setWidthHint(min, max)}</PopoverDescription>
        </PopoverHeader>
        <form className="flex flex-col gap-3" onSubmit={apply}>
          <NumberField
            value={value}
            onValueChange={preview}
            min={min}
            max={max}
            step={steps.step}
            largeStep={steps.largeStep}
            format={{ maximumFractionDigits: 0 }}
            size="sm"
          >
            <NumberFieldScrubArea label={labels.widthField} />
            <NumberFieldGroup>
              <NumberFieldDecrement />
              <NumberFieldInput ref={inputRef} className="tabular-nums" />
              <NumberFieldIncrement />
            </NumberFieldGroup>
          </NumberField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={cancel}>
              {labels.cancel}
            </Button>
            <Button type="submit" size="sm">
              {labels.apply}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
