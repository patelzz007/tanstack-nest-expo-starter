"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The toolbar's "Expand all" / "Collapse all" button for tree rows. It opens every row that has children, or closes
// them all when every one is open, and says so, because the rows it changes are not where focus is.

import { Button } from "@repo/ui/components/button";
import type { ExpandingLabels } from "@repo/ui/internal/data-grid/features/expanding/expanding-labels";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { RowData } from "@tanstack/react-table";
import { ChevronsDownUpIcon, ChevronsUpDownIcon } from "lucide-react";
import type * as React from "react";

/** The props of `DataTableExpandAll`. */
export interface DataTableExpandAllProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly labels: ExpandingLabels;
}

/** Opens or closes every tree row; nothing when no row has children. */
export function DataTableExpandAll<TData extends RowData>({ view, labels }: DataTableExpandAllProps<TData>): React.ReactNode {
  const { table, runtime } = view;
  if (!table.getCanSomeRowsExpand()) return null;
  const all = table.getIsAllRowsExpanded();

  /** Opens every row, or closes them when all are open, and announces it. */
  const onClick = (): void => {
    table.toggleAllRowsExpanded(!all);
    runtime.announce(all ? labels.collapsedAll : labels.expandedAll);
  };

  return (
    <Button variant="outline" size="sm" data-slot="data-table-expand-all" onClick={onClick}>
      {all ? <ChevronsDownUpIcon aria-hidden /> : <ChevronsUpDownIcon aria-hidden />}
      {all ? labels.collapseAll : labels.expandAll}
    </Button>
  );
}
