"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// A row's detail panel (spec §5.8 "detail panels") and the toggle that opens it. The toggle is a button with
// `aria-expanded` and, while open, `aria-controls` naming the panel. The panel is a region named "Details for <row>"
// that spans the table below its row. When the person opens it from the toggle, focus moves into the panel; Escape or
// the panel's close button closes it and puts focus back on the toggle. A panel open from the start (a saved state, a
// server render) takes no focus.

import { Button } from "@repo/ui/components/button";
import type { DetailPanelLabels } from "@repo/ui/internal/data-grid/features/detail-panel/detail-panel-labels";
import { useGridRuntime } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Row, RowData } from "@tanstack/react-table";
import { cn } from "cn";
import { ChevronDownIcon, XIcon } from "lucide-react";
import * as React from "react";

/** The id of a row's panel in the grid `gridId`. */
export function detailPanelIdOf(gridId: string, rowId: string): string {
  return `${gridId}-detail-${encodeURIComponent(rowId)}`;
}

/** The toggle of the row `rowId` in the same table as `from`, if it has one. */
function toggleOf(from: HTMLElement, rowId: string): HTMLElement | undefined {
  const table = from.closest("table");
  return [...from.ownerDocument.querySelectorAll<HTMLElement>('[data-slot="data-table-detail-toggle"]')].find(
    (toggle: HTMLElement): boolean => toggle.dataset.rowId === rowId && toggle.closest("table") === table,
  );
}

/** The props of `DataTableDetailToggle`. */
export interface DataTableDetailToggleProps<TData extends RowData> {
  readonly row: Row<GridTableFeatures, TData>;
  readonly labels: DetailPanelLabels;
  /** The row's name. */
  readonly label: string;
}

/** Opens and closes a row's detail panel. */
export function DataTableDetailToggle<TData extends RowData>(props: DataTableDetailToggleProps<TData>): React.JSX.Element {
  const { row, labels, label } = props;
  const runtime = useGridRuntime();
  const open = row.getIsExpanded();
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      data-slot="data-table-detail-toggle"
      data-row-id={row.id}
      aria-expanded={open}
      aria-controls={open ? detailPanelIdOf(runtime.id, row.id) : undefined}
      aria-label={labels.toggle(label)}
      onClick={(): void => row.toggleExpanded()}
    >
      <ChevronDownIcon
        aria-hidden
        className={cn("motion-safe:transition-transform motion-safe:duration-200", open ? "rotate-180" : "")}
      />
    </Button>
  );
}

/** The props of `DataTableDetailPanel`. */
export interface DataTableDetailPanelProps<TData extends RowData> {
  readonly row: Row<GridTableFeatures, TData>;
  /** The grid's id prefix, for the panel's id. */
  readonly gridId: string;
  readonly labels: DetailPanelLabels;
  /** The row's name. */
  readonly label: string;
  readonly children: React.ReactNode;
}

/** A row's open detail panel: a labelled region that takes focus when its toggle opened it. */
export function DataTableDetailPanel<TData extends RowData>(props: DataTableDetailPanelProps<TData>): React.JSX.Element {
  const { row, gridId, labels, label, children } = props;
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect((): void => {
    const panel = ref.current;
    // Focus follows only an opening the person did from the toggle, which still has focus.
    if (panel !== null && panel.ownerDocument.activeElement === toggleOf(panel, row.id)) panel.focus();
  }, [row.id]);

  /** Closes the panel and returns focus to its toggle. */
  const close = (from: HTMLElement): void => {
    toggleOf(from, row.id)?.focus();
    row.toggleExpanded(false);
  };

  return (
    <div
      ref={ref}
      role="region"
      id={detailPanelIdOf(gridId, row.id)}
      aria-label={labels.region(label)}
      tabIndex={-1}
      data-slot="data-table-detail-panel"
      onKeyDown={(event: React.KeyboardEvent<HTMLDivElement>): void => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.preventDefault();
        close(event.currentTarget);
      }}
      className="flex items-start gap-2 bg-muted/30 p-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-hidden focus-visible:ring-inset"
    >
      <div className="min-w-0 flex-1">{children}</div>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={labels.close(label)}
        onClick={(event: React.MouseEvent<HTMLButtonElement>): void => close(event.currentTarget)}
      >
        <XIcon aria-hidden />
      </Button>
    </div>
  );
}
