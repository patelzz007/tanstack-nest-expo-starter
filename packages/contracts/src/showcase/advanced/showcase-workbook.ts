// A spreadsheet scenario's workbook (#51), as `/showcase-datasets/:id` describes it in `workbook`: its sheets of row
// and column ids, every cell's input (a number, text or a formula marked as one), its named ranges, and the checks (a
// cell's value the dataset states, so a test and a demo can tell the formula engine got it right). It is what the
// formula engine of `@repo/ui-kit-logic` takes; a scenario reads it with this schema. Money in a workbook is in
// ringgit, as a spreadsheet user types it; the rows hold it in sen.

import { z } from "zod";

/** A cell's input: empty, a typed literal (never evaluated), or a formula marked as one. */
export const ShowcaseWorkbookCellInputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("empty") }),
  z.object({ kind: z.literal("number"), value: z.number() }),
  z.object({ kind: z.literal("text"), value: z.string() }),
  z.object({ kind: z.literal("boolean"), value: z.boolean() }),
  z.object({ kind: z.literal("formula"), text: z.string().startsWith("=") }),
]);
export type ShowcaseWorkbookCellInput = z.output<typeof ShowcaseWorkbookCellInputSchema>;

/** A sheet: its id, its name as formulas write it, and its rows and columns in display order. */
export const ShowcaseWorkbookSheetSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  rowIds: z.array(z.string()),
  columnIds: z.array(z.string()),
});
export type ShowcaseWorkbookSheet = z.output<typeof ShowcaseWorkbookSheetSchema>;

/** A cell of a sheet, by its sheet's, row's and column's ids. */
export const ShowcaseWorkbookCellSchema = z.object({
  sheetId: z.string(),
  rowId: z.string(),
  columnId: z.string(),
});

/** One cell's input. */
export const ShowcaseWorkbookCellEditSchema = z.object({
  cell: ShowcaseWorkbookCellSchema,
  input: ShowcaseWorkbookCellInputSchema,
});

/** A named range: its name, and the A1 reference it stands for, read on `sheetId`. */
export const ShowcaseWorkbookNameSchema = z.object({
  name: z.string().min(1),
  sheetId: z.string(),
  reference: z.string().min(1),
});

/** A cell whose value the dataset states: where it is, what it is, and the value it must work out to. */
export const ShowcaseWorkbookCheckSchema = ShowcaseWorkbookCellSchema.extend({
  label: z.string(),
  expected: z.number(),
});
export type ShowcaseWorkbookCheck = z.output<typeof ShowcaseWorkbookCheckSchema>;

/** A workbook: what the formula engine takes, and the checks. */
export const ShowcaseWorkbookSchema = z.object({
  sheets: z.array(ShowcaseWorkbookSheetSchema).min(1),
  cells: z.array(ShowcaseWorkbookCellEditSchema),
  names: z.array(ShowcaseWorkbookNameSchema),
  checks: z.array(ShowcaseWorkbookCheckSchema),
});
export type ShowcaseWorkbook = z.output<typeof ShowcaseWorkbookSchema>;
