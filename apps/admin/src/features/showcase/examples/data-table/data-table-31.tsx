import { PIVOT_CONFIG_VERSION, PivotConfigSchema, type PivotConfig, type PivotConfigInput } from "@repo/ui-kit-logic";
import { DataTable, pivotPreset, type DataTableAnalyticsState, type DataTableColumnDef } from "@repo/ui/components/data-table";
import { ToggleGroup, ToggleGroupItem } from "@repo/ui/components/toggle-group";
import * as React from "react";
import { z } from "zod";

import { DataTableFrame } from "./data-table-frame";
import { NUMERIC_META } from "./data-table-sample";

/** One order line: where it was sold, in which quarter, and for how much, in whole sen (minor units of MYR). */
interface Sale {
  readonly id: string;
  readonly region: string;
  readonly quarter: string;
  readonly amount: number;
}

const REGIONS: readonly string[] = ["North", "South", "East", "West"];
const QUARTERS: readonly string[] = ["Q1", "Q2", "Q3", "Q4"];
/** Sample figures: three order lines per region and quarter, each a little bigger than the last, so every cell differs. */
const LINES_PER_CELL = 3;
const BASE_AMOUNT = 400;
const REGION_STEP = 70;
const QUARTER_STEP = 45;
const LINE_STEP = 15;
const SEN_PER_RINGGIT = 100;

export const SALES: readonly Sale[] = REGIONS.flatMap((region, regionIndex) =>
  QUARTERS.flatMap((quarter, quarterIndex) =>
    Array.from({ length: LINES_PER_CELL }, (_line, line): Sale => ({
      id: `${region}-${quarter}-${String(line)}`,
      region,
      quarter,
      amount: (BASE_AMOUNT + regionIndex * REGION_STEP + quarterIndex * QUARTER_STEP + line * LINE_STEP) * SEN_PER_RINGGIT,
    })),
  ),
);

/** The order lines as the table reads them: the pivot's dimensions and its measure. */
const SALE_COLUMNS: readonly DataTableColumnDef<Sale>[] = [
  { accessorKey: "region", header: "Region", meta: { label: "Region" } },
  { accessorKey: "quarter", header: "Quarter", meta: { label: "Quarter" } },
  { accessorKey: "amount", header: "Amount", meta: { ...NUMERIC_META, label: "Amount" } },
];

/** A sale's stable id. */
function getSaleId(sale: Sale): string {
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

/** The table opens in its pivot view; the amount is money in MYR, so every figure is exact and written as ringgit. */
const FEATURES = pivotPreset({
  aggregation: { measures: [{ column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] }] },
  dimensions: ["region", "quarter"],
  values: ["amount"],
  initialConfig: pivotInputFor("sum"),
});

const count = new Intl.NumberFormat("en-MY");

/**
 * A pivot is a view of the records: `pivotPreset` turns the order lines into regions by quarters, with row totals,
 * column totals and a grand total, all worked out by the table. Switch the figure in the heading to see every cell
 * recomputed from the order lines; the table's own "Pivot" settings change the rest.
 */
export function DataTable31Example(): React.JSX.Element {
  const [aggregator, setAggregator] = React.useState<Aggregator>("sum");
  const analyticsState = React.useMemo((): Partial<DataTableAnalyticsState> => ({ pivot: pivotFor(aggregator) }), [aggregator]);

  const handleAggregatorChange = React.useCallback((values: string[]): void => {
    const next = aggregatorSchema.safeParse(values.at(0));
    if (next.success) {
      setAggregator(next.data);
    }
  }, []);

  return (
    <DataTableFrame
      title="Sales by region and quarter"
      description={`${count.format(SALES.length)} order lines, pivoted`}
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
        data={SALES}
        columns={SALE_COLUMNS}
        getRowId={getSaleId}
        aria-label="Sales by region and quarter"
        features={FEATURES}
        analyticsState={analyticsState}
      />
    </DataTableFrame>
  );
}
