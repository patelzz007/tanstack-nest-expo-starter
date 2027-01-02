// The rows of the showcase's proposal-outline dataset (#51, D3): numbered example 21's outline of a proposal, as tree
// rows the API serves one level at a time. A chapter holds the sections under it by their `parentId`.

import { z } from "zod";

/** One entry of the outline: a chapter at the top level (`parentId` empty), or a section under one. */
export const ProposalSectionRowSchema = z.object({
  id: z.string().min(1),
  parentId: z.string().min(1).nullable(),
  title: z.string().min(1),
  pages: z.int().nonnegative(),
  owner: z.string().min(1),
  /** Its place in the outline, which the outline keeps when no other sort is asked for. */
  position: z.int().min(1),
});
export type ProposalSectionRow = z.output<typeof ProposalSectionRowSchema>;
