// The rows of the showcase's prospect-database dataset (Advanced scenario 23), as
// `/showcase-datasets/prospect-database` serves them: 50,000 generated prospects (10,000 as
// `prospect-database-10000`), each with its intent score, its stage, its rep and the saved lists it is on. The API
// makes them when it starts; a table parses them with this schema.

import { z } from "zod";

/** The saved lists a prospect can be on. */
export const PROSPECT_LISTS: readonly string[] = [
  "Q1 outreach",
  "Event follow-up",
  "Partner referrals",
  "Dormant",
  "Key accounts",
];

/** The score from which a prospect counts as high intent. */
export const HIGH_INTENT_SCORE = 70;

/** The reps prospects are owned by, by name: a fixed team of twelve. */
export const PROSPECT_REP_NAMES: readonly string[] = [
  "Rovhamon Yarraryx",
  "Rovhaquen Ravhoro",
  "Kaethlix Sunvosk",
  "Galdotis Nakhavin",
  "Fenwyrin Zelvoro",
  "Caelomon Teoqumbe",
  "Vexozar Ravhathi",
  "Lyssonor Sunvuvra",
  "Quilobek Quelosk",
  "Orvybek Yarrosk",
  "Dovrawyn Lorvoro",
  "Ilothnor Quelindo",
];

/** The first instant a prospect's last activity can be: 2026-01-01 00:00 in Kuala Lumpur. */
const ACTIVITY_FROM_MS = Date.UTC(2025, 11, 31, 16);

/** The showcase's "now", 2027-01-01 00:00 in Kuala Lumpur: no activity is later. */
const ACTIVITY_TO_MS = Date.UTC(2026, 11, 31, 16);

/** The industries a prospect is in. */
export const ProspectIndustrySchema = z.enum([
  "Retail",
  "Manufacturing",
  "Logistics",
  "Hospitality",
  "Healthcare",
  "Education",
  "Technology",
]);
export type ProspectIndustry = z.output<typeof ProspectIndustrySchema>;

/** Where a prospect is in the funnel. */
export const ProspectStageSchema = z.enum(["new", "contacted", "qualified", "nurturing", "handed-over"]);
export type ProspectStage = z.output<typeof ProspectStageSchema>;

/** One prospect. `estimatedValue` is in sen; `lastActivityAt` is epoch ms. */
export const ProspectRowSchema = z.object({
  id: z.string(),
  company: z.string(),
  contact: z.string(),
  contactInitials: z.string().length(2),
  email: z.email(),
  title: z.string(),
  industry: ProspectIndustrySchema,
  state: z.string(),
  employees: z.int().min(1),
  intentScore: z.int().min(0).max(100),
  intentTopic: z.string(),
  stage: ProspectStageSchema,
  owner: z.string(),
  lists: z.array(z.string()).max(PROSPECT_LISTS.length),
  lastActivityAt: z.int().min(ACTIVITY_FROM_MS).max(ACTIVITY_TO_MS),
  estimatedValue: z.int().min(0),
});
export type ProspectRow = z.output<typeof ProspectRowSchema>;
