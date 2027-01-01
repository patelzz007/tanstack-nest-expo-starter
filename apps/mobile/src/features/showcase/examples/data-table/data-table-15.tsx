import {
  CurrencyFormatSpecSchema,
  formatCurrencyValue,
  formatInstantValue,
  formatPercentageValue,
  formatResultText,
  PercentageFormatSpecSchema,
  resolveDisplayRegion,
  type FormatResult,
} from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumn } from "@repo/ui-native/components/data-table";
import { useGridTimeZone } from "@repo/ui-native/lib/grid-time-zone";
import * as React from "react";
import { Text } from "react-native";
import { z } from "zod";

import { useShowcaseTable } from "../showcase-table-source";

/**
 * A made-up order, as the API (`mobile-priced-orders`) holds it: money in sen (integer minor units, `null` while the
 * order is still being priced), the discount in percent, the time it was placed in epoch milliseconds. The first was
 * placed at 1:00 on 1 January 2027 in Kuala Lumpur, which is still 31 December 2026 in New York: each reader sees it
 * on their own phone's clock.
 */
const ORDER_ROWS = z.object({
  id: z.string(),
  customer: z.string(),
  totalSen: z.number().int().nullable(),
  discount: z.number(),
  placedAt: z.number().int(),
});

type Order = z.output<typeof ORDER_ROWS>;

/** An order's id, which the table tracks rows by. */
function orderId(row: Order): string {
  return row.id;
}

const LOCALE = "en-MY";
const MONEY = CurrencyFormatSpecSchema.parse({ negative: "tone" });
const PERCENT = PercentageFormatSpecSchema.parse({ maximumFractionDigits: 2 });

/** A formatted value as cell text: an empty value reads as a dash, and a refund in the danger colour. */
function FormattedCell({ result }: { readonly result: FormatResult }): React.JSX.Element {
  const danger = result.kind === "formatted" && result.tone === "danger";
  return (
    <Text
      className={
        danger ? "text-label font-sans text-destructive tabular-nums" : "text-label font-sans text-foreground tabular-nums"
      }
    >
      {formatResultText(result, "—")}
    </Text>
  );
}

/** The columns for a time zone: the placed time is written on that zone's wall clock. */
function columnsFor(timeZone: string): readonly DataTableColumn<Order>[] {
  const region = resolveDisplayRegion({ locale: LOCALE, viewerTimeZone: timeZone });
  return [
    { id: "id", header: "Order", width: "sm", value: (row: Order): string => row.id },
    { id: "customer", header: "Customer", width: "lg", value: (row: Order): string => row.customer },
    {
      id: "total",
      field: "totalSen",
      header: "Total",
      align: "end",
      // The server sorts the sen; an order not yet priced sorts last either way.
      value: (row: Order): number | null => row.totalSen,
      cell: (row: Order): React.ReactNode => <FormattedCell result={formatCurrencyValue(row.totalSen, "MYR", MONEY, LOCALE)} />,
    },
    {
      id: "discount",
      header: "Discount",
      width: "sm",
      align: "end",
      value: (row: Order): number => row.discount,
      cell: (row: Order): React.ReactNode => <FormattedCell result={formatPercentageValue(row.discount, PERCENT, LOCALE)} />,
    },
    {
      id: "placedAt",
      header: "Placed",
      width: "lg",
      value: (row: Order): number => row.placedAt,
      cell: (row: Order): React.ReactNode => <FormattedCell result={formatInstantValue(row.placedAt, "dateTime", region)} />,
    },
  ];
}

// Amounts in sen as ringgit, percentages and times in the phone's own zone, all through the formatters the web grid
// uses (@repo/ui-kit-logic), so both platforms write the same text.
export function DataTable15Example(): React.JSX.Element {
  const timeZone = useGridTimeZone();
  const columns = React.useMemo((): readonly DataTableColumn<Order>[] => columnsFor(timeZone), [timeZone]);
  const { source } = useShowcaseTable("mobile-priced-orders", ORDER_ROWS);
  return (
    <DataTable
      source={source}
      getRowId={orderId}
      columns={columns}
      title="Orders"
      description={`Times are shown in ${timeZone}.`}
    />
  );
}
