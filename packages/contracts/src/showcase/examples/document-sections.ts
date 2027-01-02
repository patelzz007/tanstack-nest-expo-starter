// The rows of the showcase's document-sections datasets (#51), as `/showcase-datasets/document-sections` serves them:
// a proposal's sections, which most numbered DataTable examples list. `section-copies` holds the same sections 250
// times over and `section-due-dates` the first twelve with a due day, so each example differs only in the feature it
// shows.

import { z } from "zod";

/** Where a section stands. */
export const SectionStatusSchema = z.enum(["Done", "In Process"]);
export type SectionStatus = z.output<typeof SectionStatusSchema>;

/** One section of the proposal, with its page budget and reviewer. */
export const DocumentSectionRowSchema = z.object({
  id: z.string().min(1),
  header: z.string().min(1),
  type: z.string().min(1),
  status: SectionStatusSchema,
  /** Pages planned. */
  target: z.int().nonnegative(),
  /** Pages allowed. */
  limit: z.int().nonnegative(),
  reviewer: z.string(),
});
export type DocumentSectionRow = z.output<typeof DocumentSectionRowSchema>;

/** A section with the day it is due, as epoch milliseconds at midnight UTC (`section-due-dates`). */
export const DueSectionRowSchema = DocumentSectionRowSchema.extend({ dueOnEpochMs: z.int() });
export type DueSectionRow = z.output<typeof DueSectionRowSchema>;

/** A section with its place in the proposal's manual order, 1 first (`section-order`): only a move changes it. */
export const OrderedSectionRowSchema = DocumentSectionRowSchema.extend({ order: z.int().positive() });
export type OrderedSectionRow = z.output<typeof OrderedSectionRowSchema>;
