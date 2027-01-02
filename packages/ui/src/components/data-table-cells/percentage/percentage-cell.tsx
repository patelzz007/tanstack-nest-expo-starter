"use client";

// ============================================
// data-table-cells/percentage/percentage-cell.tsx — a percentage
// ============================================

import { formatPercentageValue, PercentageFormatSpecSchema, type PercentageFormatInput } from "@repo/ui-kit-logic";
import * as React from "react";

import { useDataTableCellFormat } from "../shared/cell-format-context";
import type { DataTableCellProps } from "../shared/cell-types";
import { FormattedCellText } from "../shared/formatted-cell-text";

/** How a percentage cell reads and writes its value: percent units or a ratio, precision, sign. */
export interface PercentageCellConfig {
  readonly format?: PercentageFormatInput | undefined;
}

/** A percentage in the consumer's locale (spec §5.9 "Percentage: precision and suffix"). */
export function PercentageCell<TRow>({
  value,
  config,
  density,
  className,
}: DataTableCellProps<TRow, PercentageCellConfig>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  const spec = React.useMemo(() => PercentageFormatSpecSchema.parse(config.format ?? {}), [config.format]);
  return (
    <FormattedCellText
      slot="cell-percentage"
      result={formatPercentageValue(value, spec, format.region.locale)}
      density={format.density}
      className={className}
    />
  );
}
