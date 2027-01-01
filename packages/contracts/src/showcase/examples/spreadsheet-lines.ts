// The rows of the showcase's Spreadsheet example datasets (#51): the budget every Spreadsheet example edits, the quote
// worked out with formulas, and the lines whose total is stored. The API serves them, sorted, filtered and searched;
// a sheet parses each row with its schema, so the admin and the API agree on one shape.

import { z } from "zod";

/** One budget line. Its id ends in a number (`b-3`); the unit price is in ringgit (major units). */
export const BudgetLineRowSchema = z.object({
  id: z.string().regex(/^[a-z]+-\d+$/u),
  item: z.string(),
  category: z.string(),
  quantity: z.int().nonnegative(),
  unitPrice: z.number().nonnegative(),
});
export type BudgetLineRow = z.output<typeof BudgetLineRowSchema>;

/** A quote's figure: a number, or a formula (text starting with `=`), or empty text. */
const QuoteFigureSchema = z.union([z.number(), z.string()]);

/** One line of a quote; its last lines add the totals up with formulas. */
export const QuoteLineRowSchema = z.object({
  id: z.string().min(1),
  item: z.string(),
  quantity: QuoteFigureSchema,
  unitPrice: QuoteFigureSchema,
  total: QuoteFigureSchema,
});
export type QuoteLineRow = z.output<typeof QuoteLineRowSchema>;

/** One line whose total is stored beside its quantity and price, as the "don't" example shows. */
export const StoredLineRowSchema = z.object({
  id: z.string().min(1),
  item: z.string(),
  quantity: z.int().nonnegative(),
  unitPrice: z.number().nonnegative(),
  total: z.number().nonnegative(),
});
export type StoredLineRow = z.output<typeof StoredLineRowSchema>;
