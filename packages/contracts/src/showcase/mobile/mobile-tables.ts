// The rows the phone's DataTable, filter and file examples read (#51), each as the API's `mobile-*` dataset sends it.

import { z } from "zod";

/** Where a document section stands. */
export const MobileSectionStatusSchema = z.enum(["Done", "In Process"]);
export type MobileSectionStatus = z.output<typeof MobileSectionStatusSchema>;

/** A section of a document (`mobile-sections`, `mobile-many-sections`). */
export const MobileSectionRowSchema = z.object({
  id: z.number().int().positive(),
  header: z.string().min(1),
  type: z.string().min(1),
  status: MobileSectionStatusSchema,
  target: z.number(),
  limit: z.number(),
  reviewer: z.string(),
});
export type MobileSectionRow = z.output<typeof MobileSectionRowSchema>;

/** An invoice (`mobile-invoices`); its amount is already written out. */
export const MobileInvoiceRowSchema = z.object({
  id: z.string(),
  merchant: z.string(),
  status: z.enum(["paid", "pending", "overdue"]),
  amount: z.string(),
});
export type MobileInvoiceRow = z.output<typeof MobileInvoiceRowSchema>;

/**
 * A made-up order (`mobile-priced-orders`): money in sen (integer minor units, `null` while the order is still being
 * priced), the discount in percent, the time it was placed in epoch milliseconds.
 */
export const MobilePricedOrderRowSchema = z.object({
  id: z.string(),
  customer: z.string(),
  totalSen: z.number().int().nullable(),
  discount: z.number(),
  placedAt: z.number().int(),
});
export type MobilePricedOrderRow = z.output<typeof MobilePricedOrderRowSchema>;

/** A member of staff (`mobile-staff`): the people the filter example narrows. */
export const MobileStaffRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  team: z.string(),
  role: z.string(),
  years: z.number(),
});
export type MobileStaffRow = z.output<typeof MobileStaffRowSchema>;

/**
 * A file or a folder (`mobile-files`): a file has its size in bytes; a folder counts its items and has no byte size
 * (so it sorts last by size).
 */
export const MobileFileRowSchema = z.discriminatedUnion("kind", [
  z.object({ id: z.string(), name: z.string(), owner: z.string(), kind: z.literal("file"), size: z.number() }),
  z.object({ id: z.string(), name: z.string(), owner: z.string(), kind: z.literal("folder"), items: z.number() }),
]);
export type MobileFileRow = z.output<typeof MobileFileRowSchema>;
