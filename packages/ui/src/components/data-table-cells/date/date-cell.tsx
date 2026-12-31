"use client";

// ============================================
// data-table-cells/date/date-cell.tsx — an instant or a calendar date
// ============================================
// An instant (epoch ms) shows on the viewer's own wall clock (Phase 0 answer 2): the zone comes from the nearest
// `DataTableCellFormatProvider`, which uses the platform zone for the server render and hydration and the viewer's zone
// after. A relative date ("5 minutes ago") shows its absolute time until the client has a clock, with the absolute time
// as its title. A calendar date (`YYYY-MM-DD`) is written in UTC and never moves to another day.

import {
  formatInstantValue,
  formatLocalDateValue,
  formatRelativeInstantValue,
  formatResultText,
  instantToIsoString,
  isRepresentableInstant,
  LocalDateSchema,
  type DateStyle,
} from "@repo/ui-kit-logic";
import { cn } from "cn";
import * as React from "react";
import { z } from "zod";

import { useDataTableCellFormat } from "../shared/cell-format-context";
import { CellPlaceholder } from "../shared/cell-placeholder";
import { CELL_TEXT_CLASS } from "../shared/cell-style";
import type { DataTableCellDensity, DataTableCellProps } from "../shared/cell-types";
import { useCellClock } from "../shared/use-cell-clock";

/** How a date cell reads and writes its value. */
export interface DateCellConfig {
  /** `absolute` (default) writes the date in `style`; `relative` writes "5 minutes ago". */
  readonly mode?: "absolute" | "relative" | undefined;
  /** The absolute style: `date` (default), `dateTime`, `fullDate`, `dayMonth`, `monthYear`, `time`, `timeWithSeconds`. */
  readonly style?: DateStyle | undefined;
  /** The value is a calendar date (`YYYY-MM-DD`), not an instant: it is never shifted by a zone. */
  readonly dateOnly?: boolean | undefined;
}

/** The classes of a date's text at a density. */
function dateClass(density: DataTableCellDensity, className: string | undefined): string {
  return cn(CELL_TEXT_CLASS[density], "whitespace-nowrap tabular-nums", className);
}

/** A date: relative or absolute, in the viewer's zone (spec §5.9 "Date: relative and absolute formatting"). */
export function DateCell<TRow>({
  value,
  config,
  density,
  className,
}: DataTableCellProps<TRow, DateCellConfig>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  const nowMs = useCellClock();
  const style = config.style ?? "date";
  const placeholderClass = cn(CELL_TEXT_CLASS[format.density], className);
  if (value === null || value === undefined) {
    return <CellPlaceholder reason="empty" className={placeholderClass} />;
  }
  if (config.dateOnly === true) {
    const date = LocalDateSchema.safeParse(value);
    if (!date.success) {
      return <CellPlaceholder reason="invalid" className={placeholderClass} />;
    }
    const text = formatResultText(formatLocalDateValue(date.data, style, format.region.locale), date.data);
    return (
      <time data-slot="cell-date" dateTime={date.data} title={text} className={dateClass(format.density, className)}>
        {text}
      </time>
    );
  }
  const epochMs = z.number().safeParse(value);
  const absolute = formatInstantValue(value, style, format.region);
  if (!epochMs.success || !isRepresentableInstant(epochMs.data) || absolute.kind !== "formatted") {
    return <CellPlaceholder reason="invalid" className={placeholderClass} />;
  }
  const shown =
    config.mode === "relative" && nowMs !== null
      ? formatResultText(formatRelativeInstantValue(epochMs.data, nowMs, format.region.locale), absolute.text)
      : absolute.text;
  return (
    <time
      data-slot="cell-date"
      data-time-zone={format.region.timeZone}
      data-time-zone-source={format.region.source}
      dateTime={instantToIsoString(epochMs.data)}
      title={formatResultText(formatInstantValue(epochMs.data, "dateTime", format.region), absolute.text)}
      className={dateClass(format.density, className)}
    >
      {shown}
    </time>
  );
}
