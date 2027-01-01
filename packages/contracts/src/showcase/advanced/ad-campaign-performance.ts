// The rows of the showcase's ad-campaign-performance dataset (Advanced scenario 1), as
// `/showcase-datasets/ad-campaign-performance` serves them: one row per ad campaign, with its spend, revenue,
// conversions and thirty days of each. The API stores them as plain JSON; a table parses them with this schema.

import { z } from "zod";

/** The days of the conversion sparkline. */
export const AD_CAMPAIGN_TREND_DAYS = 30;

/** How many audience segments a campaign is split across. */
export const AD_CAMPAIGN_AUDIENCE_COUNT = 4;

/** One audience segment and its share of the campaign, in percent. */
export const AdCampaignAudienceSchema = z.object({ segment: z.string(), share: z.number().min(0).max(100) });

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
  audiences: z.array(AdCampaignAudienceSchema).length(AD_CAMPAIGN_AUDIENCE_COUNT),
});
export type AdCampaignRow = z.output<typeof AdCampaignRowSchema>;
