"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): its callers read TanStack's table, which changes in place.

// A row's status indicator (spec §5.8 "row status indicators"): an icon for the eye, the status in words for a screen
// reader, and the same words as the indicator's tooltip. The icon is never the only signal: colour and shape differ
// per status, and the words are always there.

import type { GridRowStatus } from "@repo/ui/internal/data-grid/features/row-status/row-status-labels";
import { cn } from "cn";
import { CircleAlertIcon, CircleCheckIcon, LoaderCircleIcon, PencilLineIcon, Trash2Icon, type LucideIcon } from "lucide-react";
import type * as React from "react";

/** Each status's icon and colour. */
const LOOK: Readonly<Record<GridRowStatus, { readonly icon: LucideIcon; readonly className: string }>> = {
  draft: { icon: PencilLineIcon, className: "text-info" },
  saving: { icon: LoaderCircleIcon, className: "text-muted-foreground motion-safe:animate-spin" },
  saved: { icon: CircleCheckIcon, className: "text-success" },
  error: { icon: CircleAlertIcon, className: "text-destructive" },
  deleted: { icon: Trash2Icon, className: "text-muted-foreground" },
};

/** The props of `DataTableRowStatus`. */
export interface DataTableRowStatusProps {
  readonly status: GridRowStatus;
  /** The status in words. */
  readonly label: string;
}

/** A row's status: its icon, with its words for a screen reader and as a tooltip. */
export function DataTableRowStatus({ status, label }: DataTableRowStatusProps): React.JSX.Element {
  const { icon: Icon, className } = LOOK[status];
  return (
    <span data-slot="data-table-row-status" data-status={status} title={label} className="inline-flex items-center">
      <Icon aria-hidden className={cn("size-4", className)} />
      <span className="sr-only">{label}</span>
    </span>
  );
}
