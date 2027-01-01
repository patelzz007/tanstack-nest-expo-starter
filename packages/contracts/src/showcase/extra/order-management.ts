// The rows of the showcase's order-management dataset (extra scenario E2), as `/showcase-datasets/order-management`
// serves them: orders with their line items and fulfilment steps. Money is in sen.

import { z } from "zod";

/** The fulfilment steps an order goes through, in order. */
export const ORDER_FULFILMENT_STEPS: readonly string[] = ["Placed", "Paid", "Packed", "Shipped", "Delivered"];

/** An order's status. */
export const OrderStatusSchema = z.enum(["placed", "paid", "packed", "shipped", "delivered", "cancelled"]);
export type OrderStatus = z.output<typeof OrderStatusSchema>;

/** One line of an order. */
export const OrderLineItemSchema = z.object({
  sku: z.string(),
  product: z.string(),
  quantity: z.int().min(1),
  unitPrice: z.int().min(0),
  lineTotal: z.int().min(0),
});
export type OrderLineItem = z.output<typeof OrderLineItemSchema>;

/**
 * One line of an order on its own (`order-line-items`), as the order's detail reads its lines: the order it belongs to,
 * and its place there, 1 first.
 */
export const OrderLineItemRowSchema = OrderLineItemSchema.extend({
  id: z.string().min(1),
  orderId: z.string().min(1),
  line: z.int().positive(),
});
export type OrderLineItemRow = z.output<typeof OrderLineItemRowSchema>;

/** One fulfilment step and when it was done, or `null` while it is not. */
export const OrderStepSchema = z.object({ step: z.string(), at: z.int().nullable() });

/** One order. `total` is the line items plus shipping. */
export const OrderRowSchema = z.object({
  id: z.string(),
  customer: z.string(),
  destination: z.string(),
  channel: z.enum(["Web", "Marketplace", "Phone", "Store"]),
  status: OrderStatusSchema,
  placedAt: z.int(),
  itemCount: z.int().min(1),
  subtotal: z.int().min(0),
  shipping: z.int().min(0),
  total: z.int().min(0),
  lineItems: z.array(OrderLineItemSchema).min(1),
  stepsDone: z.int().min(1).max(ORDER_FULFILMENT_STEPS.length),
  fulfilment: z.array(OrderStepSchema).length(ORDER_FULFILMENT_STEPS.length),
});
export type OrderRow = z.output<typeof OrderRowSchema>;
