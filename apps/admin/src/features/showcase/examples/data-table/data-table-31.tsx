import { type RegionalSaleRow, RegionalSaleRowSchema } from "@repo/contracts/showcase";
import { PIVOT_CONFIG_VERSION, PivotConfigSchema, type PivotConfig, type PivotConfigInput } from "@repo/ui-kit-logic";
import {
  columnSizing,
  DataTable,
  pivotPreset,
  sorting,
  type DataTableAnalyticsState,
  type DataTableColumnDef,
  type DataTableFeature,
} from "@repo/ui/components/data-table";
import { ToggleGroup, ToggleGroupItem } from "@repo/ui/components/toggle-group";
import * as React from "react";
import { z } from "zod";

import { useShowcaseDatasetAnalytics, useShowcaseDatasetMeta } from "@/features/showcase/application/showcase-dataset-source";

import { DataTableFrame } from "./data-table-frame";
import { NUMERIC_META } from "./data-table-sample";

/** One order line: where it was sold, in which quarter, and for how much, in whole sen: the API's `regional-sales`. */
type Sale = RegionalSaleRow;

/** The API's dataset of 48 order lines: three per region and quarter. */
const SALES_DATASET = "regional-sales";

/** The order lines as the table reads them: the pivot's dimensions and its measure. */
const SALE_COLUMNS: readonly DataTableColumnDef<Sale>[] = [
  { accessorKey: "region", header: "Region", meta: { label: "Region" } },
  { accessorKey: "quarter", header: "Quarter", meta: { label: "Quarter" } },
  { accessorKey: "amount", header: "Amount", meta: { ...NUMERIC_META, label: "Amount" } },
];

/** A sale's stable id: the table's row id, for the records a pivot view never draws. */
export function getSaleId(sale: Sale): string {
  return sale.id;
}

const aggregatorSchema = z.enum(["sum", "average", "count", "max"]);
type Aggregator = z.output<typeof aggregatorSchema>;
const AGGREGATOR_LABELS: Readonly<Record<Aggregator, string>> = {
  sum: "Total",
  average: "Average",
  count: "Orders",
  max: "Largest",
};

/** What each figure is called in the pivot's value header. */
const VALUE_LABELS: Readonly<Record<Aggregator, string>> = {
  sum: "Sales",
  average: "Average sale",
  count: "Orders",
  max: "Largest sale",
};

/** The pivot for a figure, as written: regions down, quarters across, the amount aggregated, with every total. */
function pivotInputFor(aggregator: Aggregator): PivotConfigInput {
  return {
    version: PIVOT_CONFIG_VERSION,
    rows: [{ field: "region" }],
    columns: [{ field: "quarter" }],
    values: [{ id: "amount", field: "amount", aggregations: [aggregator], label: VALUE_LABELS[aggregator] }],
  };
}

/** The pivot for a figure, with every default filled in, as the analytics state holds it. */
export function pivotFor(aggregator: Aggregator): PivotConfig {
  return PivotConfigSchema.parse(pivotInputFor(aggregator));
}

/**
 * The table opens in its pivot view; the amount is money in MYR, so every figure is exact and written as ringgit. The
 * headers sort: "Region" by name, a quarter's or the total's figure orders the regions by it, and the footer's "Total"
 * orders the quarters by theirs. Each column's edge resizes it.
 */
const FEATURES: readonly DataTableFeature[] = [
  ...pivotPreset({
    aggregation: { measures: [{ column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] }] },
    dimensions: ["region", "quarter"],
    values: ["amount"],
    initialConfig: pivotInputFor("sum"),
  }),
  sorting(),
  columnSizing(),
];

const count = new Intl.NumberFormat("en-MY");

/**
 * A pivot is a view of the records: `pivotPreset` turns the order lines into regions by quarters, with row totals,
 * column totals and a grand total, all worked out by the table. Switch the figure in the heading to see every cell
 * recomputed from the order lines; the table's own "Pivot" settings change the rest.
 */
export function DataTable31Example(): React.JSX.Element {
  // The API pivots the order lines (QUERY /showcase-datasets/:id/analytics); the table draws its answer.
  const sales = useShowcaseDatasetAnalytics(SALES_DATASET, RegionalSaleRowSchema);
  const { total } = useShowcaseDatasetMeta(SALES_DATASET);
  const [aggregator, setAggregator] = React.useState<Aggregator>("sum");
  // The pivot is held here, so a header's sort and the pivot settings change it as well as the figure does.
  const [pivot, setPivot] = React.useState<PivotConfig>(() => pivotFor("sum"));
  const analyticsState = React.useMemo((): Partial<DataTableAnalyticsState> => ({ pivot }), [pivot]);

  const handleAggregatorChange = React.useCallback((values: string[]): void => {
    const next = aggregatorSchema.safeParse(values.at(0));
    if (next.success) {
      setAggregator(next.data);
      // A new figure keeps the rows and the columns; a sort by the old figure no longer applies.
      setPivot((current: PivotConfig): PivotConfig => ({ ...current, values: pivotFor(next.data).values }));
    }
  }, []);

  const handleAnalyticsStateChange = React.useCallback((next: DataTableAnalyticsState): void => {
    setPivot(next.pivot);
  }, []);

  return (
    <DataTableFrame
      title="Sales by region and quarter"
      description={`${count.format(total)} order lines, pivoted`}
      actions={
        <ToggleGroup variant="outline" size="sm" value={[aggregator]} onValueChange={handleAggregatorChange} aria-label="Figure">
          {aggregatorSchema.options.map((option) => (
            <ToggleGroupItem key={option} value={option}>
              {AGGREGATOR_LABELS[option]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      }
    >
      <DataTable
        analyticsSource={sales}
        columns={SALE_COLUMNS}
        getRowId={getSaleId}
        aria-label="Sales by region and quarter"
        features={FEATURES}
        analyticsState={analyticsState}
        onAnalyticsStateChange={handleAnalyticsStateChange}
      />
    </DataTableFrame>
  );
}
