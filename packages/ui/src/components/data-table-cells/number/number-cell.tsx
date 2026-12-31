"use client";

// ============================================
// data-table-cells/number/number-cell.tsx — a plain number
// ============================================

import { formatNumberValue, NumberFormatSpecSchema, type NumberFormatInput } from "@repo/ui-kit-logic";
import * as React from "react";

import { useDataTableCellFormat } from "../shared/cell-format-context";
import type { DataTableCellProps } from "../shared/cell-types";
import { FormattedCellText } from "../shared/formatted-cell-text";

/** How a number cell writes its value: precision, separators, notation, sign and negative style. */
export interface NumberCellConfig {
  readonly format?: NumberFormatInput | undefined;
}

/** A number in the consumer's locale (spec §5.9 "Number: precision, separators"). */
export function NumberCell<TRow>({
  value,
  config,
  density,
  className,
}: DataTableCellProps<TRow, NumberCellConfig>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  const spec = React.useMemo(() => NumberFormatSpecSchema.parse(config.format ?? {}), [config.format]);
  return (
    <FormattedCellText
      slot="cell-number"
      result={formatNumberValue(value, spec, format.region.locale)}
      density={format.density}
      className={className}
    />
  );
}
