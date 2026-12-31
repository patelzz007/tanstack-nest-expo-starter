"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// Says how many rows are selected after a person ticks or unticks a checkbox (spec §5.8). A checkbox hands its change
// to TanStack (a Shift range among others), so the count is only known on the next render: the checkbox marks the
// change as expected, and this wrapper announces the count once it has changed. Changes nobody made with a checkbox
// (a reset by a new search, a bulk action clearing the selection) are not announced here; their own part says them.

import type { RowSelectionLabels } from "@repo/ui/internal/data-grid/features/row-selection/row-selection-labels";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { RowData } from "@tanstack/react-table";
import * as React from "react";

/** What a selection checkbox tells the announcer. */
export interface SelectionAnnouncer {
  /** The next change of the selection is a person's: announce its count. */
  expect(): void;
}

const SelectionAnnouncerContext = React.createContext<SelectionAnnouncer>({ expect: (): void => undefined });

/** The announcer of the grid this checkbox is in. */
export function useSelectionAnnouncer(): SelectionAnnouncer {
  return React.use(SelectionAnnouncerContext);
}

/** The props of `DataTableSelectionAnnouncer`. */
export interface DataTableSelectionAnnouncerProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly labels: RowSelectionLabels;
  readonly children: React.ReactNode;
}

/** Wraps the table, so its checkboxes can have the count they changed announced. */
export function DataTableSelectionAnnouncer<TData extends RowData>({
  view,
  labels,
  children,
}: DataTableSelectionAnnouncerProps<TData>): React.JSX.Element {
  const { runtime } = view;
  const expected = React.useRef(false);
  const [announcer] = React.useState((): SelectionAnnouncer => ({
    expect: (): void => {
      expected.current = true;
    },
  }));
  const { announce, selection } = runtime;
  const { rowSelection } = runtime.state;
  // Each change makes a new selection object, so a change that keeps the count (another row in single mode) is said.
  React.useEffect((): void => {
    if (!expected.current) return;
    expected.current = false;
    announce(labels.selectedCount(selection.count(rowSelection)));
  }, [announce, labels, selection, rowSelection]);
  return <SelectionAnnouncerContext value={announcer}>{children}</SelectionAnnouncerContext>;
}
