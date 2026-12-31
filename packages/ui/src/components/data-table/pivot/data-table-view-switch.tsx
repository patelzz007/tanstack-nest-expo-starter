"use client";

// The switch between a DataTable's table view and its pivot view: two toggle buttons in a labelled group, the
// current one pressed.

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
}

/** The table-or-pivot switch. */
export function DataTableViewSwitch({ view, onViewChange, labels }: DataTableViewSwitchProps): React.JSX.Element {
  return (
    <div role="group" aria-label={labels.view} data-slot="data-table-view-switch" className="inline-flex rounded-md border p-0.5">
      <Button
        variant={view === "table" ? "secondary" : "ghost"}
        size="sm"
        aria-pressed={view === "table"}
        onClick={() => onViewChange("table")}
      >
        <Table2 aria-hidden="true" />
        {labels.tableView}
      </Button>
      <Button
        variant={view === "pivot" ? "secondary" : "ghost"}
        size="sm"
        aria-pressed={view === "pivot"}
        onClick={() => onViewChange("pivot")}
      >
        <Sheet aria-hidden="true" />
        {labels.pivotView}
      </Button>
    </div>
  );
}
