"use client";

// The switch between a DataTable's table view and its pivot view: two toggle buttons in a labelled group, the
// current one pressed. Each view draws its own switch, so a change of view mounts a new one; `focusOnMountRef` carries
// focus over to it (#51, plan 12.3), so a keyboard user who switched stays on the switch.

import { Button } from "@repo/ui/components/button";
import type { PivotLabels } from "@repo/ui/internal/data-grid/features/pivoting/pivot-labels";
import type { DataTableView } from "@repo/ui/internal/data-grid/features/pivoting/pivoting";
import { Sheet, Table2 } from "lucide-react";
import * as React from "react";

/** The props of {@link DataTableViewSwitch}. */
export interface DataTableViewSwitchProps {
  readonly view: DataTableView;
  readonly onViewChange: (view: DataTableView) => void;
  readonly labels: PivotLabels;
  /** Set when the view changed from a switch: the new switch focuses its pressed button once, and clears it. */
  readonly focusOnMountRef: React.RefObject<boolean>;
}

/** The table-or-pivot switch. */
export function DataTableViewSwitch({
  view,
  onViewChange,
  labels,
  focusOnMountRef,
}: DataTableViewSwitchProps): React.JSX.Element {
  const pressed = React.useRef<HTMLElement>(null);
  React.useLayoutEffect((): void => {
    if (!focusOnMountRef.current) return;
    focusOnMountRef.current = false;
    pressed.current?.focus();
  }, [focusOnMountRef]);
  return (
    <div role="group" aria-label={labels.view} data-slot="data-table-view-switch" className="inline-flex rounded-md border p-0.5">
      <Button
        variant={view === "table" ? "secondary" : "ghost"}
        size="sm"
        aria-pressed={view === "table"}
        ref={view === "table" ? pressed : undefined}
        onClick={() => onViewChange("table")}
      >
        <Table2 aria-hidden="true" />
        {labels.tableView}
      </Button>
      <Button
        variant={view === "pivot" ? "secondary" : "ghost"}
        size="sm"
        aria-pressed={view === "pivot"}
        ref={view === "pivot" ? pressed : undefined}
        onClick={() => onViewChange("pivot")}
      >
        <Sheet aria-hidden="true" />
        {labels.pivotView}
      </Button>
    </div>
  );
}
