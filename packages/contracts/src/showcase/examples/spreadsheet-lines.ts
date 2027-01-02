// The rows of the showcase's Spreadsheet example datasets (#51): the budget every Spreadsheet example edits, the quote
// worked out with formulas, the lines whose total is stored, and the sheets of the DataTable pages (the product list,
// the stock allocation and the staff rota). The API serves them, sorted, filtered and searched;
// a sheet parses each row with its schema, so the admin and the API agree on one shape.

import { z } from "zod";

/**
 * One budget line. Its id ends in a number (`b-3`); the unit price is in ringgit (major units). A line just added has
 * no item or category yet.
 */
export const BudgetLineRowSchema = z.object({
  id: z.string().regex(/^[a-z]+-\d+$/u),
  item: z.string().nullable(),
  category: z.string().nullable(),
  quantity: z.int().nonnegative(),
  unitPrice: z.number().nonnegative(),
});
export type BudgetLineRow = z.output<typeof BudgetLineRowSchema>;

/** A quote's figure: a number, or a formula (text starting with `=`), or empty (empty text, or none in its workbook). */
const QuoteFigureSchema = z.union([z.number(), z.string(), z.null()]);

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

/**
 * One product line of the product sheet (`product-lines`). The price is in ringgit (major units); the restock day is
 * an epoch day. A cell the person clears is empty, so every figure but the SKU may be missing.
 */
export const ProductLineRowSchema = z.object({
  id: z.string().min(1),
  sku: z.string().min(1),
  name: z.string().nullable(),
  category: z.string().nullable(),
  restockOn: z.int().nullable(),
  stock: z.int().nonnegative().nullable(),
  price: z.number().nonnegative().nullable(),
  status: z.string().nullable(),
});
export type ProductLineRow = z.output<typeof ProductLineRowSchema>;

/** One SKU in one warehouse (`stock-allocations`): what is on the shelf, and the units promised and held back. */
export const StockAllocationRowSchema = z.object({
  id: z.string().min(1),
  sku: z.string().min(1),
  warehouse: z.string().min(1),
  onHand: z.int().nonnegative(),
  /** Units promised to open orders. */
  allocated: z.int().nonnegative(),
  /** Units held back (damage checks, safety stock). */
  reserved: z.int().nonnegative(),
});
export type StockAllocationRow = z.output<typeof StockAllocationRowSchema>;

/** A shift code: day, evening, night, or off. */
export const StaffShiftSchema = z.enum(["D", "E", "N", "OFF"]);
export type StaffShift = z.output<typeof StaffShiftSchema>;

/** A day of the rota's week, Monday first. */
export const StaffDaySchema = z.enum(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
export type StaffDay = z.output<typeof StaffDaySchema>;

/** One person's week of the rota (`staff-rota`): a shift code for every day, each day a field of its own (so the API
 * saves, checks and counts a day), and no day ever missing. */
export const StaffWeekRowSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  Mon: StaffShiftSchema,
  Tue: StaffShiftSchema,
  Wed: StaffShiftSchema,
  Thu: StaffShiftSchema,
  Fri: StaffShiftSchema,
  Sat: StaffShiftSchema,
  Sun: StaffShiftSchema,
});
export type StaffWeekRow = z.output<typeof StaffWeekRowSchema>;
