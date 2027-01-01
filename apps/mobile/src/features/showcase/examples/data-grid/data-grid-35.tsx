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
import type { DataGridFeatures, DataGridTableLayout } from "@repo/ui-native/lib/data-grid";
import { useGridTimeZone } from "@repo/ui-native/lib/grid-time-zone";
import type { ColumnDef } from "@tanstack/react-table";
import * as React from "react";
import { Text } from "react-native";
import { z } from "zod";

import { useShowcaseDatasetSource } from "../../application/showcase-datasets";
import { useServerGrid } from "./data-grid-sample";

/**
 * A made-up product line as the API sends one (`mobile-product-lines`): revenue in sen (integer minor units), the
 * margin in percent, the last update in epoch ms.
 */
const PRODUCT_LINE_ROWS = z.object({
  id: z.string(),
  product: z.string(),
  revenueSen: z.number(),
  marginPercent: z.number(),
  updatedAt: z.number(),
});
type ProductLine = z.output<typeof PRODUCT_LINE_ROWS>;

/** All four lines on one page. */
const PAGE_SIZE = 20;

/** A line's id. */
function lineId(line: ProductLine): string {
  return line.id;
}

const LOCALE = "en-MY";
const MONEY = CurrencyFormatSpecSchema.parse({});
const MARGIN = PercentageFormatSpecSchema.parse({ maximumFractionDigits: 2, negative: "tone" });
const WIDTH = { product: 190, revenue: 140, margin: 100, updated: 170 } satisfies Record<string, number>;
const LAYOUT: DataGridTableLayout = { footerBackground: true, headerBackground: true };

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

/** The footer: the revenue of the lines on screen, summed in sen so no float ever rounds it. */
export function revenueFooter(lines: readonly ProductLine[]): readonly DataGridFootRow[] {
  const totalSen = lines.reduce((total: number, line: ProductLine): number => total + line.revenueSen, 0);
  return [
    {
      key: "total",
      cells: [
        { key: "label", content: <Text className="text-label font-sans-semibold text-foreground">Total</Text> },
        { key: "revenue", align: "end", content: <Formatted result={formatCurrencyValue(totalSen, "MYR", MONEY, LOCALE)} /> },
        { key: "rest", span: 2 },
      ],
    },
  ];
}

// Product lines from the API. Ringgit from whole sen, margins as percentages and update times in the viewer's own zone, through the formatters the
// web grid uses (@repo/ui-kit-logic): the phone and the web write the same text for the same figures.
export function DataGrid35Example(): React.JSX.Element {
  const timeZone = useGridTimeZone();
  const columns = React.useMemo((): ColumnDef<DataGridFeatures, ProductLine>[] => columnsFor(timeZone), [timeZone]);
  const source = useShowcaseDatasetSource("mobile-product-lines", PRODUCT_LINE_ROWS);
  const grid = useServerGrid({ source, columns, getRowId: lineId, pageSize: PAGE_SIZE });
  const rows = grid.page.rows;
  const footer = React.useMemo((): readonly DataGridFootRow[] => revenueFooter(rows), [rows]);
  return (
    <DataGrid table={grid.table} recordCount={grid.recordCount} isLoading={grid.isLoading} tableLayout={LAYOUT}>
      <DataGridContainer>
        <DataGridTable footer={footer} />
      </DataGridContainer>
    </DataGrid>
  );
}
