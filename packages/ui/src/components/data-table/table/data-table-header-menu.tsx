"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// One menu per column header for every feature's column commands (sort, pin, hide, auto-size…), so a header keeps a
// single, labelled control instead of one button per feature. Each feature's items are a group, groups are separated.

import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { EllipsisVerticalIcon } from "lucide-react";
import * as React from "react";

/** The props of `DataTableHeaderMenu`. */
export interface DataTableHeaderMenuProps {
  /** The trigger's accessible name, such as "Options for Name". */
  readonly label: string;
  /** Each feature's menu items, already rendered. */
  readonly groups: readonly React.ReactNode[];
}

/**
 * With a fine pointer the trigger rests hidden until its header is hovered or holds the focus, so a row of headers is
 * not a row of identical icons; a keyboard reaches it as before, and on touch it always shows, since nothing hovers.
 */
export const HEADER_MENU_TRIGGER_CLASS =
  "ms-auto shrink-0 pointer-fine:opacity-0 pointer-fine:group-hover/head:opacity-100 pointer-fine:group-focus-within/head:opacity-100 data-popup-open:opacity-100 motion-safe:transition-opacity motion-safe:duration-150";

/** A header's menu of column commands; renders nothing when no feature has a command for the column. */
export function DataTableHeaderMenu({ label, groups }: DataTableHeaderMenuProps): React.JSX.Element | null {
  if (groups.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        data-slot="data-table-header-menu"
        render={<Button variant="ghost" size="icon-xs" aria-label={label} className={HEADER_MENU_TRIGGER_CLASS} />}
      >
        <EllipsisVerticalIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {groups.map((group: React.ReactNode, index: number): React.JSX.Element => (
          <React.Fragment key={index}>
            {index === 0 ? null : <DropdownMenuSeparator />}
            <DropdownMenuGroup>{group}</DropdownMenuGroup>
          </React.Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
