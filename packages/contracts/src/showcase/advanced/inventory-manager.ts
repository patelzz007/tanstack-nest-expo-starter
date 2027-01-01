// The rows of the showcase's inventory-manager dataset (Advanced scenario 29), as
// `/showcase-datasets/inventory-manager` serves them: 10,000 generated stock lines, each with its month, its month-end
// count, its value at cost and whether it needs reordering. The API makes them when it starts; a table parses them
// with this schema.

import { z } from "zod";

/** The purchase-order budget the reorder view drafts against, in sen: RM 250,000. */
export const INVENTORY_PO_BUDGET = 25_000_000;

/** The departments a stock line is in. */
export const InventoryDepartmentSchema = z.enum(["Homeware", "Kitchen", "Pantry", "Stationery", "Outdoor"]);
export type InventoryDepartment = z.output<typeof InventoryDepartmentSchema>;

/** A stock line's standing. */
export const InventoryStatusSchema = z.enum(["in stock", "low", "out of stock"]);
export type InventoryStatus = z.output<typeof InventoryStatusSchema>;

/** One stock line. Quantities are units; money is in sen. */
export const InventoryRowSchema = z.object({
  id: z.string(),
  sku: z.string(),
  name: z.string(),
  department: InventoryDepartmentSchema,
  supplier: z.string(),
  opening: z.int().min(0),
  receipts: z.int().min(0),
  sales: z.int().min(0),
  adjustments: z.int().max(0),
  closing: z.int().min(0),
  monthEndCount: z.int().min(0),
  countVariance: z.int(),
  unitCost: z.int().positive(),
  stockValue: z.int().min(0),
  stockFlow: z.array(z.int().min(0)).length(12),
  reorderPoint: z.int().min(0),
  reorderQuantity: z.int().positive(),
  needsReorder: z.boolean(),
  poValue: z.int().min(0),
  status: InventoryStatusSchema,
});
export type InventoryRow = z.output<typeof InventoryRowSchema>;
