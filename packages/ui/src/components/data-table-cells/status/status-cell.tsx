"use client";

// ============================================
// data-table-cells/status/status-cell.tsx — a status with its semantic tone
// ============================================

import { StatusBadge, type StatusTone } from "@repo/ui/components/status-badge";
import { cn } from "cn";
import * as React from "react";
import { z } from "zod";

import { useDataTableCellFormat } from "../shared/cell-format-context";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { CELL_TEXT_CLASS } from "../shared/cell-style";
import type { DataTableCellProps } from "../shared/cell-types";

/** One status a column can hold: the stored value, the words shown, and what it means. */
export interface StatusCellOption {
  readonly value: string;
  readonly label: string;
  readonly tone: StatusTone;
}

/** The statuses of a column. A value not listed shows as itself, in the neutral tone. */
export interface StatusCellConfig {
  readonly options: readonly StatusCellOption[];
}

/**
 * A status pill (spec §5.9 "Status: configurable status variants"). The label is always text, so the tone is never the
 * only signal. The options are looked up in a `Map`, so a value such as `__proto__` reads nothing from a prototype.
 */
export function StatusCell<TRow>({
  value,
  config,
  density,
  className,
}: DataTableCellProps<TRow, StatusCellConfig>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  const options = React.useMemo(
    () => new Map(config.options.map((option): [string, StatusCellOption] => [option.value, option])),
    [config.options],
  );
  if (value === null || value === undefined) {
    return <CellPlaceholder reason="empty" className={cn(CELL_TEXT_CLASS[format.density], className)} />;
  }
  const key = z.union([z.string(), z.number(), z.boolean()]).safeParse(value);
  if (!key.success) {
    return <CellPlaceholder reason="invalid" className={cn(CELL_TEXT_CLASS[format.density], className)} />;
  }
  const status = String(key.data);
  const option = options.get(status);
  return (
    <StatusBadge
      tone={option?.tone ?? "neutral"}
      size={format.density === "compact" ? "sm" : "default"}
      className={className}
      data-slot="cell-status"
      data-status={status}
    >
      {option?.label ?? status}
    </StatusBadge>
  );
}
