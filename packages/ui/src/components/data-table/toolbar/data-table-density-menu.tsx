"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The toolbar's density menu (spec §5.12; Phase 0 answer 10). Three choices in a radio group, the current one ticked;
// choosing one resizes every row at once and says so politely, since the change happens outside the menu. Choosing
// another density undoes it.

import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import type { DensityLabels } from "@repo/ui/internal/data-grid/features/density/density-labels";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import { GRID_DENSITIES, type GridDensity } from "@repo/ui/internal/data-grid/grid-state";
import type { RowData } from "@tanstack/react-table";
import { Rows3Icon } from "lucide-react";
import type * as React from "react";

/** The props of `DataTableDensityMenu`. */
export interface DataTableDensityMenuProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly labels: DensityLabels;
}

/** A menu that sets how much room each row takes. */
export function DataTableDensityMenu<TData extends RowData>({
  view,
  labels,
}: DataTableDensityMenuProps<TData>): React.JSX.Element {
  const { runtime } = view;
  const current = runtime.state.density;

  /** Sets the density and says so; choosing the current one changes nothing. */
  const choose = (next: GridDensity): void => {
    if (next === current) return;
    runtime.update("density", next, "user");
    runtime.announce(labels.changed(labels.names[next]));
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger data-slot="data-table-density-menu" render={<Button variant="outline" size="sm" />}>
        <Rows3Icon aria-hidden />
        {labels.trigger}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{labels.trigger}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={current}>
            {GRID_DENSITIES.map((option: GridDensity): React.JSX.Element => (
              <DropdownMenuRadioItem key={option} value={option} closeOnClick onClick={(): void => choose(option)}>
                {labels.names[option]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
