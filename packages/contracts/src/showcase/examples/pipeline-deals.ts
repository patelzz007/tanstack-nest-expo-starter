// The rows of the showcase's pipeline-deals dataset (#51): the deals the nested-filter example (filters 10) narrows.
// The account a deal is with is kept flat (`accountName`, `accountRegion`, `accountSeats`), so the API filters and
// sorts by it like any other field.

import { z } from "zod";

/**
 * One deal: its stage and where that sits in the pipeline (`stageRank`, so the API sorts by the pipeline), its owner and
 * the owner's name, its amount in whole dollars, and the account it is with.
 */
export const PipelineDealRowSchema = z.object({
  id: z.string().min(1),
  stage: z.string().min(1),
  stageRank: z.int().min(-1),
  owner: z.string().min(1),
  ownerName: z.string().min(1),
  amount: z.number().nonnegative(),
  accountName: z.string().min(1),
  accountRegion: z.string().min(1),
  accountSeats: z.int().nonnegative(),
});
export type PipelineDealRow = z.output<typeof PipelineDealRowSchema>;
