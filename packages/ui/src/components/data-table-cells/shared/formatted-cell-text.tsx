// ============================================
// data-table-cells/shared/formatted-cell-text.tsx — one formatted value as cell text
// ============================================

import type { FormatResult } from "@repo/ui-kit-logic";
import { cn } from "cn";
import * as React from "react";

import { CellPlaceholder } from "./cell-placeholder";
import { CELL_TEXT_CLASS, TONE_TEXT_CLASS } from "./cell-style";
import type { DataTableCellDensity } from "./cell-types";

/** The props of {@link FormattedCellText}. */
export interface FormattedCellTextProps {
  /** The renderer's `data-slot`, such as `cell-number`. */
  readonly slot: string;
  readonly result: FormatResult;
  readonly density: DataTableCellDensity;
  /** Tabular digits, so numbers in a column line up. Default true. */
  readonly numeric?: boolean | undefined;
  readonly className?: string | undefined;
}

/**
 * A formatter's result as text at a density: the text in its own tone (a negative amount in the `tone` style is
 * danger-coloured, and keeps its minus sign), or the named placeholder for an empty or invalid value.
 */
export function FormattedCellText({
  slot,
  result,
  density,
  numeric = true,
  className,
}: FormattedCellTextProps): React.JSX.Element {
  if (result.kind !== "formatted") {
    return <CellPlaceholder reason={result.kind} className={cn(CELL_TEXT_CLASS[density], className)} />;
  }
  return (
    <span
      data-slot={slot}
      data-negative={result.negative ? "" : undefined}
      className={cn(
        CELL_TEXT_CLASS[density],
        numeric && "tabular-nums",
        result.tone === null ? null : TONE_TEXT_CLASS[result.tone],
        className,
      )}
    >
      {result.text}
    </span>
  );
}
