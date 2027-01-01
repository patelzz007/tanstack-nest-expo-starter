// Extra scenario E4, Revenue analytics (PRESETS.md): a year of revenue facts pivoted, segments and their channels down,
// quarters across, this year's revenue beside last year's in every cell, with row, column and grand totals summed
// exactly. The pivot settings move month, region and channel onto either axis; "Table" shows the facts themselves,
// with the growth on last year. The key figures compare the year with the one before.

import type { PivotConfigInput } from "@repo/ui-kit-logic";
import {
  analyticsCell,
  DataTable,
  pivotPreset,
  type DataTableColumnDef,
  type MeasureOptions,
} from "@repo/ui/components/data-table";
import { cellRenderer } from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";

import { revenueAnalyticsDataset, SAMPLE_CURRENCY, type RevenueFact } from "@/features/showcase/sample-data/data-grid";

import { ExtraScenario } from "./data-table-extra-shared";

/** The measures: every money column, in sen, summed exactly. */
export const REVENUE_MEASURES: readonly MeasureOptions[] = ["revenue", "priorYearRevenue", "forecast"].map(
  (column): MeasureOptions => ({ column, kind: "money", currency: SAMPLE_CURRENCY, aggregations: ["sum"] }),
);

/**
 * The pivot it opens with: segments and their channels down, quarters across, this year beside last year. Region is
 * offered in the settings but not opened on an axis: its keys have spaces ("East Coast"), which the pivot's header ids
 * do not yet escape, so a cell's `headers` would name ids that do not exist.
 */
export const REVENUE_PIVOT: PivotConfigInput = {
  version: 1,
  rows: [{ field: "segment" }, { field: "channel" }],
  columns: [{ field: "quarter" }],
  values: [
    { id: "revenue", field: "revenue", aggregations: ["sum"] },
    { id: "priorYearRevenue", field: "priorYearRevenue", aggregations: ["sum"] },
  ],
};

const money = analyticsCell(cellRenderer<RevenueFact, "currency">("currency", { currency: SAMPLE_CURRENCY }));

const COLUMNS: readonly DataTableColumnDef<RevenueFact>[] = [
  { accessorKey: "periodLabel", header: "Month" },
  { accessorKey: "quarter", header: "Quarter" },
  {
    accessorKey: "segment",
    header: "Segment",
    cell: analyticsCell(cellRenderer<RevenueFact, "badge">("badge", { variant: "secondary" })),
  },
  { accessorKey: "region", header: "Region" },
  {
    accessorKey: "channel",
    header: "Channel",
    cell: analyticsCell(cellRenderer<RevenueFact, "badge">("badge", { variant: "outline" })),
  },
  { accessorKey: "revenue", header: "Revenue", meta: { align: "end" }, cell: money },
  { accessorKey: "priorYearRevenue", header: "Last year", meta: { align: "end" }, cell: money },
  { accessorKey: "forecast", header: "Forecast", meta: { align: "end" }, cell: money },
  {
    accessorKey: "growth",
    header: "Growth",
    meta: { align: "end" },
    cell: analyticsCell(cellRenderer<RevenueFact, "trend">("trend", { unit: "percent" })),
  },
];

// TODO(#51 wiring): exporting() joins this list, so the pivot as shown (its headers, cells and totals) exports to XLSX.
const FEATURES = pivotPreset({
  aggregation: { measures: REVENUE_MEASURES },
  dimensions: ["segment", "region", "channel", "quarter", "periodLabel"],
  values: ["revenue", "priorYearRevenue", "forecast"],
  aggregators: ["sum", "average", "min", "max"],
  initialConfig: REVENUE_PIVOT,
});

const FACTS: readonly RevenueFact[] = revenueAnalyticsDataset.rows().toArray();
const KPIS = revenueAnalyticsDataset.kpis(FACTS);

/** Extra scenario E4: revenue by segment, channel and quarter against last year, with exact totals. */
export function DataTableExtraE04Example(): React.JSX.Element {
  return (
    <ExtraScenario kpis={KPIS} kpiLabel="Key figures of the year" comparisonLabel="on last year">
      <DataTable data={FACTS} columns={COLUMNS} getRowId={(fact): string => fact.id} aria-label="Revenue" features={FEATURES} />
    </ExtraScenario>
  );
}
