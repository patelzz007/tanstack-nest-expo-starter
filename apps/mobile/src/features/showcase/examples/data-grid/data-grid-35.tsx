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
import { DataGrid, DataGridContainer, DataGridTable, type DataGridFootRow } from "@repo/ui-native/components/data-grid";
import { dataGridFeatures, type DataGridFeatures, type DataGridTableLayout } from "@repo/ui-native/lib/data-grid";
import { useGridTimeZone } from "@repo/ui-native/lib/grid-time-zone";
import { useTable, type ColumnDef } from "@tanstack/react-table";
import * as React from "react";
import { Text } from "react-native";

/** A made-up product line: revenue in sen (integer minor units), the margin in percent, the last update in epoch ms. */
interface ProductLine {
  readonly id: string;
  readonly product: string;
  readonly revenueSen: number;
  readonly marginPercent: number;
  readonly updatedAt: number;
}

// Seeded sample data, the same every run.
const LINES: readonly ProductLine[] = [
  {
    id: "p1",
    product: "Kopi O beans, 1 kg",
    revenueSen: 1_284_550,
    marginPercent: 32.5,
    updatedAt: Date.UTC(2026, 11, 31, 17, 0),
  },
  { id: "p2", product: "Teh tarik mix, 500 g", revenueSen: 643_020, marginPercent: 28, updatedAt: Date.UTC(2027, 0, 1, 2, 30) },
  { id: "p3", product: "Kaya jam, 6 jars", revenueSen: 219_900, marginPercent: -4.75, updatedAt: Date.UTC(2027, 0, 1, 8, 5) },
  { id: "p4", product: "Pandan cake, whole", revenueSen: 98_000, marginPercent: 41.2, updatedAt: Date.UTC(2027, 0, 2, 0, 40) },
];

const LOCALE = "en-MY";
const MONEY = CurrencyFormatSpecSchema.parse({});
const MARGIN = PercentageFormatSpecSchema.parse({ maximumFractionDigits: 2, negative: "tone" });
const WIDTH = { product: 190, revenue: 140, margin: 100, updated: 170 } satisfies Record<string, number>;
const LAYOUT: DataGridTableLayout = { footerBackground: true, headerBackground: true };
/** The whole revenue, summed in sen so no float ever rounds it. */
const TOTAL_SEN = LINES.reduce((total: number, line: ProductLine): number => total + line.revenueSen, 0);

/** A formatted value as cell text, in the danger colour when its format says so. */
function Formatted({ result }: { readonly result: FormatResult }): React.JSX.Element {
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

/** The columns for a time zone: the update time is written on that zone's wall clock. */
function columnsFor(timeZone: string): ColumnDef<DataGridFeatures, ProductLine>[] {
  const region = resolveDisplayRegion({ locale: LOCALE, viewerTimeZone: timeZone });
  return [
    { accessorKey: "product", header: "Product", size: WIDTH.product },
    {
      accessorKey: "revenueSen",
      header: "Revenue",
      size: WIDTH.revenue,
      meta: { align: "end" },
      cell: ({ row }) => <Formatted result={formatCurrencyValue(row.original.revenueSen, "MYR", MONEY, LOCALE)} />,
    },
    {
      accessorKey: "marginPercent",
      header: "Margin",
      size: WIDTH.margin,
      meta: { align: "end" },
      cell: ({ row }) => <Formatted result={formatPercentageValue(row.original.marginPercent, MARGIN, LOCALE)} />,
    },
    {
      accessorKey: "updatedAt",
      header: "Updated",
      size: WIDTH.updated,
      cell: ({ row }) => <Formatted result={formatInstantValue(row.original.updatedAt, "dateTime", region)} />,
    },
  ];
}

const FOOTER: readonly DataGridFootRow[] = [
  {
    key: "total",
    cells: [
      { key: "label", content: <Text className="text-label font-sans-semibold text-foreground">Total</Text> },
      { key: "revenue", align: "end", content: <Formatted result={formatCurrencyValue(TOTAL_SEN, "MYR", MONEY, LOCALE)} /> },
      { key: "rest", span: 2 },
    ],
  },
];

// Ringgit from whole sen, margins as percentages and update times in the viewer's own zone, through the formatters the
// web grid uses (@repo/ui-kit-logic): the phone and the web write the same text for the same figures.
export function DataGrid35Example(): React.JSX.Element {
  const timeZone = useGridTimeZone();
  const columns = React.useMemo((): ColumnDef<DataGridFeatures, ProductLine>[] => columnsFor(timeZone), [timeZone]);
  const table = useTable({
    features: dataGridFeatures,
    columns,
    data: LINES,
    getRowId: (line: ProductLine): string => line.id,
  });
  return (
    <DataGrid table={table} recordCount={LINES.length} tableLayout={LAYOUT}>
      <DataGridContainer>
        <DataGridTable footer={FOOTER} />
      </DataGridContainer>
    </DataGrid>
  );
}
