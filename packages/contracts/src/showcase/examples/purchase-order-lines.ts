// The rows of the showcase's purchase-order-lines dataset (#51), as `/showcase-datasets/purchase-order-lines` serves
// them: the lines of purchase orders that DataTable example 34 edits in place. A line of more than 500 units needs a
// manager's approval, which the API refuses to write.

import { z } from "zod";

/** The suppliers a line is ordered from. */
export const PurchaseSupplierSchema = z.enum(["northwind", "acme", "globex", "initech"]);
export type PurchaseSupplier = z.output<typeof PurchaseSupplierSchema>;

/** One purchase order line. Money is in sen (MYR minor units); the due date is an instant in epoch milliseconds. */
export const PurchaseOrderLineRowSchema = z.object({
  id: z.string().min(1),
  item: z.string().min(1),
  supplier: PurchaseSupplierSchema,
  quantity: z.int().positive(),
  unitPrice: z.int().positive(),
  /** Percent off the line. */
  discount: z.number().min(0).max(100),
  due: z.int(),
  tags: z.array(z.string()).readonly(),
  urgent: z.boolean(),
});
export type PurchaseOrderLineRow = z.output<typeof PurchaseOrderLineRowSchema>;
