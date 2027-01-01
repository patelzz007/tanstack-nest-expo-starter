// The rows of the showcase's support-scorecard dataset (Advanced scenario 17), as
// `/showcase-datasets/support-scorecard` serves them: one row per support agent, with their QA score by channel. The
// API stores them as plain JSON; a table parses them with this schema.

import { z } from "zod";

/** The channels an agent's QA score is broken down by. */
export const SUPPORT_CHANNELS: readonly string[] = ["Email", "Chat", "Phone", "Social"];

/** The first-reply target, in minutes. */
export const SUPPORT_FIRST_REPLY_TARGET_MINUTES = 30;

/** The resolution target, in hours. */
export const SUPPORT_RESOLUTION_TARGET_HOURS = 24;

/** One agent. */
export const SupportScorecardRowSchema = z.object({
  id: z.string(),
  agent: z.string(),
  team: z.string(),
  qaScore: z.number().min(0).max(100),
  csat: z.number().min(0).max(100),
  tickets: z.int().positive(),
  reopenRate: z.number().min(0).max(100),
  firstReplyMinutes: z.number().positive(),
  resolutionHours: z.number().positive(),
  slaBreaches: z.int().min(0),
  sla: z.enum(["met", "breached"]),
  coaching: z.string(),
  qaByChannel: z.array(z.object({ channel: z.string(), score: z.number().min(0).max(100) })).length(SUPPORT_CHANNELS.length),
});
export type SupportScorecardRow = z.output<typeof SupportScorecardRowSchema>;
