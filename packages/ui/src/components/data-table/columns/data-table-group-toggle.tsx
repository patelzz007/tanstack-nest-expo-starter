"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// A column group's collapse toggle (spec §5.4 "collapsible groups"). It names what it does ("Collapse Money", "Expand
// Money"), says whether the group is open with `aria-expanded`, and announces the change, since the columns it hides
// or shows are away from focus. The group's header stays, so focus stays on the toggle and the change can be undone.

import { Button } from "@repo/ui/components/button";
import type { ColumnGroupsLabels } from "@repo/ui/internal/data-grid/features/column-groups/column-groups-labels";
import { gridColumnLabel } from "@repo/ui/internal/data-grid/grid-columns";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Header, RowData } from "@tanstack/react-table";
import { ChevronsLeftRightIcon, ChevronsRightLeftIcon } from "lucide-react";
import type * as React from "react";

/** The props of `DataTableGroupToggle`. */
export interface DataTableGroupToggleProps<TData extends RowData> {
  readonly header: Header<GridTableFeatures, TData>;
  readonly view: GridView<TData>;
  readonly labels: ColumnGroupsLabels;
  readonly collapsed: boolean;
}

/** Collapses a column group to one column, or expands it again. */
export function DataTableGroupToggle<TData extends RowData>(props: DataTableGroupToggleProps<TData>): React.JSX.Element {
  const { header, view, labels, collapsed } = props;
  const { runtime } = view;
  const { id } = header.column;
  const label = gridColumnLabel(header.column);

  /** Flips the group and says what happened. */
  const onClick = (): void => {
    runtime.update(
      "collapsedColumnGroups",
      (previous: readonly string[]): readonly string[] =>
        collapsed ? previous.filter((group: string): boolean => group !== id) : [...previous, id],
      "user",
    );
    runtime.announce(collapsed ? labels.expanded(label) : labels.collapsed(label));
  };

  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-expanded={!collapsed}
      aria-label={collapsed ? labels.expand(label) : labels.collapse(label)}
      data-slot="data-table-group-toggle"
      className="shrink-0"
      onClick={onClick}
    >
      {collapsed ? <ChevronsLeftRightIcon aria-hidden /> : <ChevronsRightLeftIcon aria-hidden />}
    </Button>
  );
}
