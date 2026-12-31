"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// One row in a side sheet (spec §5.8 "side sheets"): a button at the row's end opens the kit's `Sheet` with whatever
// the consumer renders for the row. One sheet is open at a time. The sheet is a modal dialog named by its title, so
// focus moves into it and Escape closes it; on close, focus goes back to the button that opened it. The sheet slides in
// from the reading direction's end: the right, or the left in a right-to-left page. Which row is open is the feature's
// own state for the table, never a state slice.

import { Button } from "@repo/ui/components/button";
import type { GridTableStore } from "@repo/ui/components/data-table/rows/table-store";
import { useGridTableStore } from "@repo/ui/components/data-table/rows/table-store";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@repo/ui/components/sheet";
import type { SideSheetLabels } from "@repo/ui/internal/data-grid/features/side-sheet/side-sheet-labels";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Row, RowData } from "@tanstack/react-table";
import { PanelRightOpenIcon } from "lucide-react";
import type * as React from "react";

/** Which row's sheet is open, the button that opened it, and the edge it slides in from. */
export interface DataTableRowSheetState {
  readonly rowId: string | null;
  readonly opener: HTMLElement | null;
  readonly side: "left" | "right";
}

/** No sheet open. */
export const CLOSED_ROW_SHEET: DataTableRowSheetState = { rowId: null, opener: null, side: "right" };

/** The props of `DataTableRowSheetOpener`. */
export interface DataTableRowSheetOpenerProps<TData extends RowData> {
  readonly row: Row<GridTableFeatures, TData>;
  readonly store: GridTableStore<DataTableRowSheetState>;
  readonly labels: SideSheetLabels;
  /** The row's name. */
  readonly label: string;
}

/** Opens its row's sheet. */
export function DataTableRowSheetOpener<TData extends RowData>(props: DataTableRowSheetOpenerProps<TData>): React.JSX.Element {
  const { row, store, labels, label } = props;
  const open = useGridTableStore(store).rowId === row.id;
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      data-slot="data-table-row-sheet-opener"
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={labels.open(label)}
      onClick={(event: React.MouseEvent<HTMLButtonElement>): void => {
        const opener = event.currentTarget;
        const side = opener.closest("[dir]")?.getAttribute("dir") === "rtl" ? "left" : "right";
        store.update(() => ({ rowId: row.id, opener, side }));
      }}
    >
      <PanelRightOpenIcon aria-hidden className="rtl:-scale-x-100" />
    </Button>
  );
}

/** Renders a row's sheet content, for any row type. */
export type DataTableRowSheetRender = <TData extends RowData>(
  row: Row<GridTableFeatures, TData>,
  close: () => void,
) => React.ReactNode;

/** The props of `DataTableRowSheet`. */
export interface DataTableRowSheetProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly store: GridTableStore<DataTableRowSheetState>;
  readonly labels: SideSheetLabels;
  /** The sheet's title for a row. */
  readonly title: (row: Row<GridTableFeatures, TData>) => string;
  readonly render: DataTableRowSheetRender;
}

/** The open row's sheet; closed when no row is open or the open row is gone. */
export function DataTableRowSheet<TData extends RowData>(props: DataTableRowSheetProps<TData>): React.JSX.Element {
  const { view, store, labels, title, render } = props;
  const state = useGridTableStore(store);
  const row = view.table
    .getCoreRowModel()
    .flatRows.find((each: Row<GridTableFeatures, TData>): boolean => each.id === state.rowId);

  /** Closes the sheet (the sheet only ever asks to close: nothing in it opens it); focus goes back to its opener. */
  const close = (): void => store.update((previous: DataTableRowSheetState) => ({ ...previous, rowId: null }));

  return (
    <Sheet open={row !== undefined} onOpenChange={close}>
      {row === undefined ? null : (
        <SheetContent
          side={state.side}
          labels={{ close: labels.close }}
          finalFocus={(): HTMLElement | null => state.opener}
          data-slot="data-table-row-sheet"
        >
          <SheetHeader>
            <SheetTitle>{title(row)}</SheetTitle>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{render(row, close)}</div>
        </SheetContent>
      )}
    </Sheet>
  );
}
