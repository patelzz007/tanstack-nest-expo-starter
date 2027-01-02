// The rows of the showcase's section-revisions dataset (#51): the saved revisions of each proposal section, which the
// nested-table example (23) shows under the section it opens.

import { z } from "zod";

/** One saved revision of one section. `sectionId` is the section's id, by which a table reads one section's revisions. */
export const SectionRevisionRowSchema = z.object({
  id: z.string().min(1),
  sectionId: z.string().min(1),
  version: z.string().min(1),
  author: z.string().min(1),
  change: z.string().min(1),
});
export type SectionRevisionRow = z.output<typeof SectionRevisionRowSchema>;
