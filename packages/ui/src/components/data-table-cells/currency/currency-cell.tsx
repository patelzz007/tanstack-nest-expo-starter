"use client";

// ============================================
// data-table-cells/currency/currency-cell.tsx — money from integer minor units
// ============================================

import { CurrencyFormatSpecSchema, formatCurrencyValue, type CurrencyFormatInput } from "@repo/ui-kit-logic";
import * as React from "react";

import { useDataTableCellFormat } from "../shared/cell-format-context";
import type { DataTableCellProps } from "../shared/cell-types";
import { FormattedCellText } from "../shared/formatted-cell-text";

/** The currency of a money cell, fixed or per row, and how it is written. */
export interface CurrencyCellConfig<TRow> {
  /** An ISO 4217 code (`MYR`, `JPY`, `KWD`): any active currency (Phase 0 answer 11). */
  readonly currency: string;
  /** The currency of each row, for a multi-currency column; wins over `currency`. */
  readonly currencyFor?: ((row: TRow) => string) | undefined;
  readonly format?: CurrencyFormatInput | undefined;
}

/**
 * A money amount: the cell's value is a count of the currency's minor units (answer 42), written with the ISO 4217
 * exponent in the consumer's locale. An unknown code or a fractional amount shows the invalid placeholder.
 */
export function CurrencyCell<TRow>({
  row,
  value,
  config,
  density,
  className,
}: DataTableCellProps<TRow, CurrencyCellConfig<TRow>>): React.JSX.Element {
  const format = useDataTableCellFormat(density);
  const spec = React.useMemo(() => CurrencyFormatSpecSchema.parse(config.format ?? {}), [config.format]);
  const currency = config.currencyFor === undefined ? config.currency : config.currencyFor(row);
  return (
    <FormattedCellText
      slot="cell-currency"
      result={formatCurrencyValue(value, currency, spec, format.region.locale)}
      density={format.density}
      className={className}
    />
  );
}
