// The rows of the showcase's campaign-target-review dataset (Advanced scenario 3), as
// `/showcase-datasets/campaign-target-review` serves them: one row per campaign, with a quarter of weekly actuals
// against target and its creatives. The API stores them as plain JSON; a table parses them with this schema.

import { z } from "zod";

/** The weeks of the review (a quarter). */
export const CAMPAIGN_REVIEW_WEEKS = 13;

export const CampaignChannelSchema = z.enum(["Search", "Social", "Retail media", "Display", "Out of home"]);

export const CampaignCreativeSchema = z.object({
  name: z.string(),
  format: z.enum(["Static", "Video", "Carousel"]),
  clicks: z.int().min(0),
});

/** One campaign under review. Money is in sen. */
export const CampaignTargetRowSchema = z.object({
  id: z.string(),
  campaign: z.string(),
  channel: CampaignChannelSchema,
  market: z.string(),
  owner: z.string(),
  actual: z.int().min(0),
  target: z.int().positive(),
  variance: z.int(),
  variancePercent: z.number(),
  attainment: z.number().min(0),
  weeklyActuals: z.array(z.int().min(0)).length(CAMPAIGN_REVIEW_WEEKS),
  weeklyTargets: z.array(z.int().min(0)).length(CAMPAIGN_REVIEW_WEEKS),
  creatives: z.array(CampaignCreativeSchema).min(1).max(4),
  notes: z.string(),
});
export type CampaignTargetRow = z.output<typeof CampaignTargetRowSchema>;
