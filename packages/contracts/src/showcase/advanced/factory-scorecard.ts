// The rows of the showcase's factory-scorecard dataset (Advanced scenario 11), as
// `/showcase-datasets/factory-scorecard` serves them: one row per supplier factory, with its spend, its rank and its
// on-time-in-full rate against the goal. The API stores them as plain JSON; a table parses them with this schema.

import { z } from "zod";

/** The public description's count of factories. */
export const FACTORY_COUNT = 26;

/** The shared OTIF goal, in percent. */
export const FACTORY_OTIF_GOAL = 95;

export const FactoryCallSchema = z.enum(["Increase", "Hold", "Reduce", "Exit"]);

/** One factory. Spend is in sen. */
export const FactoryRowSchema = z.object({
  id: z.string(),
  factory: z.string(),
  country: z.string(),
  category: z.enum(["Textiles", "Packaging", "Electronics", "Furniture", "Ceramics"]),
  spend: z.int().positive(),
  rank: z.int().min(1),
  previousRank: z.int().min(1),
  rankChange: z.int(),
  otif: z.number().min(0).max(100),
  otifGoal: z.number(),
  call: FactoryCallSchema,
  callReason: z.string(),
});
export type FactoryRow = z.output<typeof FactoryRowSchema>;
