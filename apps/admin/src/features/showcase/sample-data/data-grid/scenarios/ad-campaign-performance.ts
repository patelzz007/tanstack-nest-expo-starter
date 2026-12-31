// Scenario 1, Ad Campaign Performance: campaigns with 30-day conversion sparklines, ROAS against a target, the share
// of new buyers, and a KPI band that rolls up the visible rows. The detail sheet's three tabs read `dailyConversions`,
// `dailySpend` and `audiences`.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { sampleTeam } from "../toolkit/sample-names";
import type { NonEmptyList, SampleRandom } from "../toolkit/sample-random";
import { addDays, localDateOf, SAMPLE_WINDOW_START_MS } from "../toolkit/sample-time";
import { moneyBetween, percentBetween, recordId, SAMPLE_CURRENCY, sampleSeries, sumMinorUnits } from "../toolkit/sample-values";

const CHANNELS: NonEmptyList<"Search" | "Social" | "Display" | "Video" | "Marketplace"> = [
  "Search",
  "Social",
  "Display",
  "Video",
  "Marketplace",
];
const PRODUCTS: NonEmptyList<string> = [
  "Pandan Kettle",
  "Batik Tote",
  "Rattan Lamp",
  "Monsoon Jacket",
  "Kopi Grinder",
  "Orchid Diffuser",
];
const AUDIENCES: NonEmptyList<string> = ["Returning buyers", "Lookalike", "Interest", "Retargeting"];
/** The days of the conversion sparkline. */
export const AD_CAMPAIGN_TREND_DAYS = 30;

const AudienceSchema = z.object({ segment: z.string(), share: z.number().min(0).max(100) });

/** One campaign. Money is in sen; `roas` is revenue per ringgit spent. */
export const AdCampaignRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  channel: z.enum(["Search", "Social", "Display", "Video", "Marketplace"]),
  status: z.enum(["active", "paused", "ended", "draft"]),
  owner: z.string(),
  startDate: z.iso.date(),
  spend: z.int().min(0),
  revenue: z.int().min(0),
  conversions: z.int().min(0),
  dailyConversions: z.array(z.int().min(1)).length(AD_CAMPAIGN_TREND_DAYS),
  dailySpend: z.array(z.int().min(0)).length(AD_CAMPAIGN_TREND_DAYS),
  roas: z.number().min(0),
  roasTarget: z.number().positive(),
  newBuyerShare: z.number().min(0).max(100),
  ctr: z.number().min(0).max(100),
  costPerAcquisition: z.int().min(0),
  audiences: z.array(AudienceSchema).length(AUDIENCES.length),
});

/** One campaign. */
export type AdCampaignRow = z.output<typeof AdCampaignRowSchema>;

/** The audience mix of a campaign: shares that add up to 100 %. */
function audienceMix(random: SampleRandom): AdCampaignRow["audiences"] {
  const weights = AUDIENCES.map((): number => random.integer(1, 10));
  const total = weights.reduce((sum, weight): number => sum + weight, 0);
  return AUDIENCES.map((segment, index): AdCampaignRow["audiences"][number] => ({
    segment,
    share: Math.round((weights[index] / total) * 1000) / 10,
  }));
}

/** The campaigns. */
function generate(random: SampleRandom, size: number): AdCampaignRow[] {
  const owners = sampleTeam(random.fork("owners"), 8);
  return Array.from({ length: size }, (_, index): AdCampaignRow => {
    const channel = random.pick(CHANNELS);
    const status = random.weighted<AdCampaignRow["status"]>([
      { value: "active", weight: 6 },
      { value: "paused", weight: 2 },
      { value: "ended", weight: 1 },
      { value: "draft", weight: 1 },
    ]);
    const dailyConversions = sampleSeries(random, {
      length: AD_CAMPAIGN_TREND_DAYS,
      start: random.integer(5, 60),
      volatility: 8,
      min: 1,
      decimals: 0,
    });
    const dailySpend = Array.from({ length: AD_CAMPAIGN_TREND_DAYS }, (): number => moneyBetween(random, 50, 900));
    const spend = sumMinorUnits(dailySpend);
    const roas = random.decimal(0.6, 6.5, 2);
    const conversions = dailyConversions.reduce((sum, value): number => sum + value, 0);
    return {
      id: recordId("CMP", index + 1, 4),
      name: `${random.pick(PRODUCTS)} · ${channel}`,
      channel,
      status,
      owner: random.pick(owners).fullName,
      startDate: addDays(localDateOf(SAMPLE_WINDOW_START_MS), random.integer(0, 300)),
      spend,
      revenue: Math.round(spend * roas),
      conversions,
      dailyConversions,
      dailySpend,
      roas,
      roasTarget: random.pick([2, 2.5, 3, 4]),
      newBuyerShare: percentBetween(random, 5, 70),
      ctr: percentBetween(random, 0.2, 9, 2),
      costPerAcquisition: Math.round(spend / conversions),
      audiences: audienceMix(random),
    };
  });
}

/** The KPI band: totals of the rows shown, and the blended ROAS. */
function kpis(rows: readonly AdCampaignRow[]): SampleKpiInput[] {
  const spend = sumMinorUnits(rows.map((row): number => row.spend));
  const revenue = sumMinorUnits(rows.map((row): number => row.revenue));
  return [
    {
      id: "spend",
      label: "Spend",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: spend, polarity: "neutral" },
      source: { columnId: "spend", aggregation: "sum" },
    },
    {
      id: "revenue",
      label: "Revenue",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: revenue },
      source: { columnId: "revenue", aggregation: "sum" },
    },
    {
      id: "conversions",
      label: "Conversions",
      format: { type: "number" },
      value: { current: rows.reduce((sum, row): number => sum + row.conversions, 0) },
      source: { columnId: "conversions", aggregation: "sum" },
    },
    {
      id: "roas",
      label: "Blended ROAS",
      format: { type: "number", maximumFractionDigits: 2 },
      value: { current: spend === 0 ? 0 : Math.round((revenue / spend) * 100) / 100, target: 3 },
    },
  ];
}

/** Scenario 1's dataset. */
export const adCampaignPerformanceDataset = defineSampleDataset<AdCampaignRow>({
  scenario: {
    id: "ad-campaign-performance",
    number: "1",
    title: "Ad Campaign Performance",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "analytics",
  },
  mode: "eager",
  rowSchema: AdCampaignRowSchema,
  rowId: (row): string => row.id,
  defaultSize: 48,
  maxSize: 200,
  columns: [
    { id: "name", header: "Campaign", renderer: "text", pin: "left" },
    { id: "channel", header: "Channel", renderer: "badge" },
    { id: "status", header: "Status", renderer: "status" },
    { id: "owner", header: "Owner", renderer: "avatar" },
    {
      id: "spend",
      header: "Spend",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "revenue",
      header: "Revenue",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "dailyConversions", header: "Conversions, 30 days", renderer: "sparkline", variant: "line" },
    { id: "conversions", header: "Conversions", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    {
      id: "roas",
      header: "ROAS",
      renderer: "bar",
      variant: "value",
      planned: "bar:bullet",
      format: { type: "number", maximumFractionDigits: 2 },
      aggregation: "average",
    },
    {
      id: "newBuyerShare",
      header: "New buyers",
      renderer: "bar",
      variant: "value",
      format: { type: "percentage" },
      aggregation: "average",
    },
    {
      id: "ctr",
      header: "CTR",
      renderer: "percentage",
      format: { type: "percentage", maximumFractionDigits: 2 },
      aggregation: "average",
    },
    {
      id: "costPerAcquisition",
      header: "CPA",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "average",
    },
    { id: "startDate", header: "Started", renderer: "date", format: { type: "localDate" } },
  ],
  generate,
  kpis,
});
