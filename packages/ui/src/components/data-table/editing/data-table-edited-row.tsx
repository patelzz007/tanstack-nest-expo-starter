"use client";

// A body row's edit status (spec §5.7). When a save of one of its cells settles, the row flashes saved or refused once,
// with the row motion's own flash (its `--data-table-flash-saved` / `--data-table-flash-error` tints and timing; none
// under reduced motion), and carries `data-edit-status` for a moment, for styles and tests. It is not `data-status`,
// which is the row status feature's, from the consumer's data. While one of its saves is on its way it is `aria-busy`.

import { isGridRowWritePending } from "@repo/ui-kit-logic";
import type { GridEditingState } from "@repo/ui/internal/data-grid/features/editing/editing-state";
import { prefersReducedMotion } from "@repo/ui/lib/core/theme-transition";
import * as React from "react";
import { z } from "zod";

import { ROW_MOTION } from "../motion/row-motion";
import { DataTableRowProps } from "../rows/data-table-row-props";
import { type GridTableStore, useGridTableStore } from "../rows/table-store";

/** An element the Web Animations API can animate (jsdom has none). */
const AnimatableSchema = z.object({ animate: z.function() });

/** Flashes the cells of `row` the tint of `tone`, as the row motion does (the cells, so a pinned one flashes too). */
export function flashEditedRow(row: HTMLTableRowElement, tone: "saved" | "error"): void {
  if (!AnimatableSchema.safeParse(row).success || prefersReducedMotion()) return;
  const tint = getComputedStyle(row).getPropertyValue(`--data-table-flash-${tone}`).trim();
  if (tint === "") return;
  for (const cell of row.querySelectorAll<HTMLTableCellElement>(":scope > td")) {
    cell.animate([{ backgroundColor: tint }, {}], ROW_MOTION.flash);
  }
}

/** The props of `DataTableEditedRow`. */
export interface DataTableEditedRowProps {
  readonly store: GridTableStore<GridEditingState>;
  readonly rowId: string;
  readonly children: React.ReactElement;
}

/** Marks the row `children` draws with its edit status, and flashes it when a save settles. */
export function DataTableEditedRow({ store, rowId, children }: DataTableEditedRowProps): React.ReactElement {
  const state = useGridTableStore(store);
  const row = React.useRef<HTMLTableRowElement | null>(null);
  const flash = state.flashes.get(rowId) ?? null;
  const pending = isGridRowWritePending(state.writes, rowId);
  React.useLayoutEffect((): void => {
    if (flash !== null && row.current !== null) flashEditedRow(row.current, flash.tone);
  }, [flash]);
  return (
    <DataTableRowProps ref={row} aria-busy={pending || undefined} data-edit-status={flash?.tone}>
      {children}
    </DataTableRowProps>
  );
}
