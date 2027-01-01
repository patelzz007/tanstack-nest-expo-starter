// ReUI Advanced scenario 3, Campaign Target Review (PRESETS.md §3): campaigns' actual sales against target, in channel
// bands with their subtotals, a grand total, the variance as a bar split around zero, the attainment tinted where it
// is well short of or well past the target, the key figures above, and a chart of the variance by channel.
//
// The analytics path: the channel bands, their subtotals and the grand total are the scenario's shape, and only the
// analytics view draws grouped rows. That view has no sort buttons, pinning, slots or row sheets, so the key figures
// come through the table's `kpis` prop, the rows arrive sorted best first within each band, and the filter row and the
// five-tab sheet wait for the engine (the TODOs below).

import type { ConditionalRuleInput, NumberFormatInput } from "@repo/ui-kit-logic";
import {
  analyticsCell,
  DataTable,
  scorecardPreset,
  sorting,
  type DataTableAnalyticsState,
  type DataTableColumnDef,
  type DataTableFeature,
  type DataTableKpi,
  type GridState,
  type MeasureOptions,
} from "@repo/ui/components/data-table";
import { cellRenderer } from "@repo/ui/components/data-table-cells/data-table-cells";
import * as React from "react";

import { compactMoneyKpi, tableKpiOf } from "@/features/showcase/examples/data-table/data-table-scenario-parts";
import { campaignTargetReviewDataset, SAMPLE_CURRENCY, type CampaignTargetRow } from "@/features/showcase/sample-data/data-grid";

/** The campaigns, the same every time. */
const CAMPAIGNS: readonly CampaignTargetRow[] = campaignTargetReviewDataset.rows().toArray();

/** The widest variance either side of zero, in percent, so every bar shares one scale. */
export const VARIANCE_SCALE = Math.max(1, ...CAMPAIGNS.map((campaign) => Math.abs(campaign.variancePercent)));

/** A signed percentage in percent units, "+12.5". */
const SIGNED_PERCENT: NumberFormatInput = { maximumFractionDigits: 1, signDisplay: "exceptZero" };

/** The columns. The bands group by channel; every money column is summed in each band. */
const COLUMNS: readonly DataTableColumnDef<CampaignTargetRow>[] = [
  { accessorKey: "campaign", header: "Campaign", size: 230 },
  {
    accessorKey: "channel",
    header: "Channel",
    size: 130,
    cell: analyticsCell(cellRenderer<CampaignTargetRow, "badge">("badge", { variant: "outline" })),
  },
  { accessorKey: "market", header: "Market", size: 150 },
  {
    accessorKey: "owner",
    header: "Owner",
    size: 190,
    cell: analyticsCell(cellRenderer<CampaignTargetRow, "avatar">("avatar", {})),
  },
  {
    accessorKey: "actual",
    header: "Actual",
    size: 140,
    meta: { align: "end", description: "Sales the campaign drove this quarter" },
    cell: analyticsCell(cellRenderer<CampaignTargetRow, "currency">("currency", { currency: SAMPLE_CURRENCY })),
  },
  {
    accessorKey: "target",
    header: "Target",
    size: 140,
    meta: { align: "end" },
    cell: analyticsCell(cellRenderer<CampaignTargetRow, "currency">("currency", { currency: SAMPLE_CURRENCY })),
  },
  {
    accessorKey: "variance",
    header: "Variance",
    size: 140,
    meta: { align: "end", description: "Actual less target" },
    cell: analyticsCell(
      cellRenderer<CampaignTargetRow, "currency">("currency", {
        currency: SAMPLE_CURRENCY,
        format: { signDisplay: "exceptZero" },
      }),
    ),
  },
  {
    accessorKey: "variancePercent",
    header: "vs target, %",
    size: 190,
    meta: { description: "The variance as a share of target: right of the line is ahead, left is behind" },
    cell: analyticsCell(
      cellRenderer<CampaignTargetRow, "bar">("bar", {
        variant: "diverging",
        max: VARIANCE_SCALE,
        tone: "success",
        format: SIGNED_PERCENT,
      }),
    ),
  },
  {
    accessorKey: "attainment",
    header: "Attainment",
    size: 120,
    meta: { align: "end", description: "Actual as a share of target" },
    cell: analyticsCell(
      cellRenderer<CampaignTargetRow, "percentage">("percentage", {
        format: { input: "percent", maximumFractionDigits: 1 },
      }),
    ),
  },
];

/** The attainment tints: red text under 90 % of target, green at 110 % and over. */
const RULES: readonly ConditionalRuleInput[] = [
  {
    id: "attainment-short",
    columnId: "attainment",
    condition: { kind: "threshold", operator: "lt", value: 90 },
    style: { tone: "danger", surface: "text", weight: "strong" },
  },
  {
    id: "attainment-ahead",
    columnId: "attainment",
    condition: { kind: "threshold", operator: "gte", value: 110 },
    style: { tone: "success", surface: "text", weight: "strong" },
  },
];

/** A money measure: each band's sum of one column. */
function moneySum(column: string): MeasureOptions {
  return { column, kind: "money", currency: SAMPLE_CURRENCY, aggregations: ["sum"] };
}

/** The features, built once: the table reads its list on the first render. */
function reviewFeatures(): readonly DataTableFeature[] {
  return [
    sorting(),
    // TODO(#51 engine): filtering({ filterRow: true }) — a filter row: text on the campaign, a select on the market, a range on the attainment.
    ...scorecardPreset({
      measures: [
        moneySum("actual"),
        moneySum("target"),
        moneySum("variance"),
        // Weighted by target, each band's average is its actual over its target: the band's own attainment.
        {
          column: "variancePercent",
          aggregations: ["weightedAverage"],
          weightColumn: "target",
          format: { type: "percentage", signDisplay: "exceptZero" },
        },
        { column: "attainment", aggregations: ["weightedAverage"], weightColumn: "target", format: { type: "percentage" } },
      ],
      grouping: { columns: ["channel", "market", "owner"] },
      totals: { subtotals: "header", grandTotal: true },
      rules: RULES,
      analytics: { chart: { column: "variance", aggregator: "sum" } },
    }),
    // TODO(#51 engine): detailPanel({ variant: "sheet" }) on the analytics view — a campaign's five tabs (weekly actuals, weekly targets, creatives, markets, notes), stepped with J and K.
  ];
}

/** Within each band, the campaigns furthest ahead of target first. */
const INITIAL_STATE: Partial<GridState> = { sorting: [{ id: "variancePercent", desc: true }] };

/** The rows banded by channel. */
const INITIAL_ANALYTICS: Partial<DataTableAnalyticsState> = { grouping: [{ column: "channel" }] };

/** The key figures of every campaign. */
const KPIS: readonly DataTableKpi[] = campaignTargetReviewDataset.kpis(CAMPAIGNS).map(compactMoneyKpi).map(tableKpiOf);

/**
 * Scenario 3. The key figures sit above the channel bands; each band's header row carries its sums and its own
 * attainment, and the last row the grand total. Collapse a band, group by market or owner instead, or open the chart
 * of the variance by channel.
 */
export function DataTableScenario03Example(): React.JSX.Element {
  const [features] = React.useState(reviewFeatures);
  return (
    <DataTable
      data={CAMPAIGNS}
      columns={COLUMNS}
      getRowId={(campaign: CampaignTargetRow): string => campaign.id}
      aria-label="Campaigns against target"
      features={features}
      initialState={INITIAL_STATE}
      initialAnalyticsState={INITIAL_ANALYTICS}
      kpis={KPIS}
    />
  );
}
