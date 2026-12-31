// Scenario 3, Campaign Target Review: campaigns' actual spend-driven sales against target, the variance split around
// zero, grouped into channel bands, with a filter row (text on the campaign, a select on the market, a range on the
// attainment). The detail sheet's five tabs, stepped with J and K, read `weeklyActuals`, `weeklyTargets`, `creatives`,
// `markets` and `notes`.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { brandName, sampleTeam } from "../toolkit/sample-names";
import { MALAYSIAN_STATES } from "../toolkit/sample-places";
import type { SampleRandom } from "../toolkit/sample-random";
import { moneyBetween, percentOf, recordId, SAMPLE_CURRENCY, sumMinorUnits } from "../toolkit/sample-values";

/** The weeks of the review (a quarter). */
export const CAMPAIGN_REVIEW_WEEKS = 13;

const ChannelSchema = z.enum(["Search", "Social", "Retail media", "Display", "Out of home"]);
const CreativeSchema = z.object({ name: z.string(), format: z.enum(["Static", "Video", "Carousel"]), clicks: z.int().min(0) });

/** One campaign under review. Money is in sen. */
export const CampaignTargetRowSchema = z.object({
  id: z.string(),
  campaign: z.string(),
  channel: ChannelSchema,
  market: z.string(),
  owner: z.string(),
  actual: z.int().min(0),
  target: z.int().positive(),
  variance: z.int(),
  variancePercent: z.number(),
  attainment: z.number().min(0),
  weeklyActuals: z.array(z.int().min(0)).length(CAMPAIGN_REVIEW_WEEKS),
  weeklyTargets: z.array(z.int().min(0)).length(CAMPAIGN_REVIEW_WEEKS),
  creatives: z.array(CreativeSchema).min(1).max(4),
  notes: z.string(),
});

/** One campaign. */
export type CampaignTargetRow = z.output<typeof CampaignTargetRowSchema>;

const NOTES = [
  "Creative refresh planned for next flight.",
  "Budget moved from display mid-quarter.",
  "Tracking gap in week 6, backfilled.",
  "Holding spend until stock lands.",
];

/** The campaigns, a few per channel. */
function generate(random: SampleRandom, size: number): CampaignTargetRow[] {
  const owners = sampleTeam(random.fork("owners"), 6);
  return Array.from({ length: size }, (_, index): CampaignTargetRow => {
    const weeklyTargets = Array.from({ length: CAMPAIGN_REVIEW_WEEKS }, (): number => moneyBetween(random, 2000, 12_000));
    const pace = random.decimal(0.7, 1.3, 3);
    const weeklyActuals = weeklyTargets.map((week): number => Math.round(week * pace * random.decimal(0.85, 1.15, 3)));
    const actual = sumMinorUnits(weeklyActuals);
    const target = sumMinorUnits(weeklyTargets);
    const variance = actual - target;
    return {
      id: recordId("CTR", index + 1, 4),
      campaign: `${brandName(random)} ${random.pick(["Raya", "Year-End", "Back to School", "Payday", "Mid-Year"])}`,
      // Channels in turn, so every band has campaigns.
      channel: ChannelSchema.options[index % ChannelSchema.options.length],
      market: random.pick(MALAYSIAN_STATES).name,
      owner: random.pick(owners).fullName,
      actual,
      target,
      variance,
      variancePercent: percentOf(variance, target),
      attainment: percentOf(actual, target),
      weeklyActuals,
      weeklyTargets,
      creatives: Array.from({ length: random.integer(1, 4) }, (_slot, creative): z.output<typeof CreativeSchema> => ({
        name: `Creative ${String.fromCharCode(65 + creative)}`,
        format: random.pick(CreativeSchema.shape.format.options),
        clicks: random.integer(200, 40_000),
      })),
      notes: random.pick(NOTES),
    };
  });
}

/** The totals of the rows shown: actual, target, variance, and attainment. */
function kpis(rows: readonly CampaignTargetRow[]): SampleKpiInput[] {
  const actual = sumMinorUnits(rows.map((row): number => row.actual));
  const target = sumMinorUnits(rows.map((row): number => row.target));
  const money = { type: "currency", currency: SAMPLE_CURRENCY } satisfies SampleKpiInput["format"];
  return [
    {
      id: "actual",
      label: "Actual",
      format: money,
      value: { current: actual, target },
      source: { columnId: "actual", aggregation: "sum" },
    },
    {
      id: "target",
      label: "Target",
      format: money,
      value: { current: target, polarity: "neutral" },
      source: { columnId: "target", aggregation: "sum" },
    },
    {
      id: "variance",
      label: "Variance",
      format: money,
      value: { current: actual - target },
      source: { columnId: "variance", aggregation: "sum" },
    },
    {
      id: "attainment",
      label: "Attainment",
      format: { type: "percentage" },
      value: { current: percentOf(actual, target), target: 100 },
    },
  ];
}

/** Scenario 3's dataset. */
export const campaignTargetReviewDataset = defineSampleDataset<CampaignTargetRow>({
  scenario: {
    id: "campaign-target-review",
    number: "3",
    title: "Campaign Target Review",
    catalogue: "advanced",
    entry: "DataTable",
    preset: "analytics",
  },
  mode: "eager",
  rowSchema: CampaignTargetRowSchema,
  rowId: (row): string => row.id,
  defaultSize: 40,
  maxSize: 200,
  columns: [
    { id: "campaign", header: "Campaign", renderer: "text", pin: "left" },
    { id: "channel", header: "Channel", renderer: "badge" },
    { id: "market", header: "Market", renderer: "text" },
    { id: "owner", header: "Owner", renderer: "avatar" },
    {
      id: "actual",
      header: "Actual",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "target",
      header: "Target",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "variance",
      header: "Variance",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "variancePercent", header: "vs target", renderer: "bar", variant: "diverging", format: { type: "percentage" } },
    { id: "attainment", header: "Attainment", renderer: "percentage", format: { type: "percentage" }, aggregation: "average" },
  ],
  generate,
  kpis,
});
