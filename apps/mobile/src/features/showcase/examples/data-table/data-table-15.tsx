import {
  CurrencyFormatSpecSchema,
  formatCurrencyValue,
  formatInstantValue,
  formatPercentageValue,
  formatResultText,
  PercentageFormatSpecSchema,
  resolveDisplayRegion,
  type DataTableClientPagination,
  type FormatResult,
} from "@repo/ui-kit-logic";
import { DataTable, type DataTableColumn } from "@repo/ui-native/components/data-table";
import { useGridTimeZone } from "@repo/ui-native/lib/grid-time-zone";
import * as React from "react";
import { Text } from "react-native";

/** A made-up order: money in sen (integer minor units), the time it was placed in epoch milliseconds. */
interface Order {
  readonly id: string;
  readonly customer: string;
  /** `null` while the order is still being priced. */
  readonly totalSen: number | null;
  /** The discount, in percent. */
  readonly discount: number;
  readonly placedAt: number;
}

// Seeded sample data. The first order was placed at 1:00 on 1 January 2027 in Kuala Lumpur, which is still
// 31 December 2026 in New York: each reader sees it on their own phone's clock.
const ORDERS: readonly Order[] = [
  { id: "ORD-1041", customer: "Kedai Kopi Aminah", totalSen: 12_450, discount: 0, placedAt: Date.UTC(2026, 11, 31, 17, 0) },
  { id: "ORD-1042", customer: "Syarikat Lim & Anak", totalSen: 389_900, discount: 12.5, placedAt: Date.UTC(2027, 0, 2, 3, 30) },
  { id: "ORD-1043", customer: "Restoran Nasi Kandar Ali", totalSen: -4_500, discount: 0, placedAt: Date.UTC(2027, 0, 3, 9, 15) },
  { id: "ORD-1044", customer: "Butik Siti", totalSen: null, discount: 5, placedAt: Date.UTC(2027, 0, 4, 1, 45) },
  {
    id: "ORD-1045",
    customer: "Penang Hardware Sdn Bhd",
    totalSen: 1_250_000,
    discount: 7.25,
    placedAt: Date.UTC(2027, 0, 5, 6, 0),
  },
];

const LOCALE = "en-MY";
const MONEY = CurrencyFormatSpecSchema.parse({ negative: "tone" });
const PERCENT = PercentageFormatSpecSchema.parse({ maximumFractionDigits: 2 });
const PAGINATION: DataTableClientPagination<Order> = { mode: "client", getRowId: (row: Order): string => row.id };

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
      header: "Total",
      align: "end",
      // The table sorts the sen; an order not yet priced sorts last either way.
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
  return (
    <DataTable
      data={ORDERS}
      columns={columns}
      pagination={PAGINATION}
      title="Orders"
      description={`Times are shown in ${timeZone}.`}
    />
  );
}
