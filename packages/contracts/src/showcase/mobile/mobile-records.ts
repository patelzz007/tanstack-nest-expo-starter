// The rows the phone's larger DataGrid examples read (#51): employees with balances, orders with line items, a
// department tree, a product sheet, long lists, a metric matrix and product lines, each as the API's `mobile-*`
// dataset sends it.

import { z } from "zod";

/** Where an employee's account stands. */
export const MobileEmployeeStatusSchema = z.enum(["Active", "Inactive", "Pending", "Blocked"]);
export type MobileEmployeeStatus = z.output<typeof MobileEmployeeStatusSchema>;

/** An employee (`mobile-employees`, 48 of them, and its smaller copies). */
export const MobileEmployeeRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.string(),
  status: MobileEmployeeStatusSchema,
  balance: z.number(),
  transactions: z.number(),
});
export type MobileEmployeeRow = z.output<typeof MobileEmployeeRowSchema>;

/** One line of an order. */
export const MobileOrderItemSchema = z.object({
  id: z.string(),
  product: z.string(),
  category: z.string(),
  price: z.number(),
  quantity: z.number(),
});
export type MobileOrderItem = z.output<typeof MobileOrderItemSchema>;

/** Where an order stands. */
export const MobileOrderStatusSchema = z.enum(["Paid", "Shipped", "Pending", "Refunded"]);
export type MobileOrderStatus = z.output<typeof MobileOrderStatusSchema>;

/** An order (`mobile-orders`): its line items ride along, its total is the server's. */
export const MobileOrderRowSchema = z.object({
  id: z.string(),
  number: z.string(),
  customer: z.string(),
  status: MobileOrderStatusSchema,
  items: z.array(MobileOrderItemSchema),
  total: z.number(),
});
export type MobileOrderRow = z.output<typeof MobileOrderRowSchema>;

/**
 * One node of the organisation (`mobile-org`): its parent's id (`null` for a department) and how many children it
 * has, so a branch is a query for the rows whose parent it is.
 */
export const MobileOrgNodeRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(["department", "team", "member"]),
  role: z.string().nullable(),
  parentId: z.string().nullable(),
  children: z.number(),
});
export type MobileOrgNodeRow = z.output<typeof MobileOrgNodeRowSchema>;

/** A product of the sheet (`mobile-products`); its name, stock and price can be changed. */
export const MobileProductRowSchema = z.object({
  id: z.string(),
  sku: z.string(),
  name: z.string(),
  stock: z.number(),
  price: z.number(),
});
export type MobileProductRow = z.output<typeof MobileProductRowSchema>;

/** A numbered row of a long list (`mobile-log-rows`, 200; `mobile-log-rows-60`, the feed's). */
export const MobileLogRowSchema = z.object({
  id: z.string(),
  index: z.number(),
  name: z.string(),
  email: z.string(),
  balance: z.number(),
});
export type MobileLogRow = z.output<typeof MobileLogRowSchema>;

/** A row of the metric matrix (`mobile-metrics`, 1,000 rows): its position, and its 36 metrics `m1` to `m36`. */
export const MobileMetricRowSchema = z.object({ id: z.string(), index: z.number() }).catchall(z.number());
export type MobileMetricRow = z.output<typeof MobileMetricRowSchema>;

/**
 * A made-up product line (`mobile-product-lines`): revenue in sen (integer minor units), the margin in percent, the
 * last update in epoch ms.
 */
export const MobileProductLineRowSchema = z.object({
  id: z.string(),
  product: z.string(),
  revenueSen: z.number(),
  marginPercent: z.number(),
  updatedAt: z.number(),
});
export type MobileProductLineRow = z.output<typeof MobileProductLineRowSchema>;
