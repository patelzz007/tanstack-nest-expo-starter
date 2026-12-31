// Extra scenario E2, Order management: orders with their line items (the expanded rows), a status for the quick-filter
// tabs, and the fulfilment steps for a timeline strip. A step has an instant once it is done, in order.

import { z } from "zod";

import { defineSampleDataset, type SampleKpiInput } from "../toolkit/sample-dataset";
import { companyName } from "../toolkit/sample-names";
import { MALAYSIAN_STATES } from "../toolkit/sample-places";
import type { NonEmptyList, SampleRandom } from "../toolkit/sample-random";
import { HOUR_MS, instantBetween, SAMPLE_AS_OF_MS, SAMPLE_WINDOW_START_MS } from "../toolkit/sample-time";
import { moneyBetween, recordId, roundMoneyBetween, SAMPLE_CURRENCY, sampleSku, sumMinorUnits } from "../toolkit/sample-values";

/** The fulfilment steps, in order. */
export const ORDER_FULFILMENT_STEPS: readonly string[] = ["Placed", "Paid", "Packed", "Shipped", "Delivered"];

const PRODUCTS: NonEmptyList<string> = [
  "Pandan Kettle",
  "Batik Tote",
  "Rattan Lamp",
  "Teak Tray",
  "Kopi Grinder",
  "Orchid Diffuser",
  "Songket Cushion",
];

/** An order's status. */
const OrderStatusSchema = z.enum(["placed", "paid", "packed", "shipped", "delivered", "cancelled"]);
type OrderStatus = z.output<typeof OrderStatusSchema>;

/** How many fulfilment steps an order of each status has done. */
const STEPS_DONE: Readonly<Record<OrderStatus, number>> = {
  placed: 1,
  paid: 2,
  packed: 3,
  shipped: 4,
  delivered: 5,
  cancelled: 1,
};

const LineItemSchema = z.object({
  sku: z.string(),
  product: z.string(),
  quantity: z.int().min(1),
  unitPrice: z.int().min(0),
  lineTotal: z.int().min(0),
});

const StepSchema = z.object({ step: z.string(), at: z.int().nullable() });

/** One order. Money is in sen; `total` is the line items plus shipping. */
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
  lineItems: z.array(LineItemSchema).min(1),
  stepsDone: z.int().min(1).max(ORDER_FULFILMENT_STEPS.length),
  fulfilment: z.array(StepSchema).length(ORDER_FULFILMENT_STEPS.length),
});

/** One order. */
export type OrderRow = z.output<typeof OrderRowSchema>;

/** An order's line items. */
function lineItemsOf(random: SampleRandom): OrderRow["lineItems"] {
  return Array.from({ length: random.integer(1, 5) }, (): OrderRow["lineItems"][number] => {
    const quantity = random.integer(1, 6);
    const unitPrice = moneyBetween(random, 12, 480);
    return { sku: sampleSku(random, "HW"), product: random.pick(PRODUCTS), quantity, unitPrice, lineTotal: quantity * unitPrice };
  });
}

/** The steps an order has done, each a few hours after the one before. */
function fulfilmentOf(random: SampleRandom, placedAt: number, done: number): OrderRow["fulfilment"] {
  let at = placedAt;
  return ORDER_FULFILMENT_STEPS.map((step, index): OrderRow["fulfilment"][number] => {
    if (index >= done) {
      return { step, at: null };
    }
    at += index === 0 ? 0 : random.integer(1, 30) * HOUR_MS;
    return { step, at };
  });
}

/** The orders, newest first. */
function generate(random: SampleRandom, size: number): OrderRow[] {
  return Array.from({ length: size }, (_, index): OrderRow => {
    const status = random.weighted<OrderStatus>([
      { value: "placed", weight: 1 },
      { value: "paid", weight: 2 },
      { value: "packed", weight: 2 },
      { value: "shipped", weight: 3 },
      { value: "delivered", weight: 6 },
      { value: "cancelled", weight: 1 },
    ]);
    const lineItems = lineItemsOf(random);
    const subtotal = sumMinorUnits(lineItems.map((item): number => item.lineTotal));
    const shipping = roundMoneyBetween(random, 0, 25);
    const placedAt = instantBetween(random, SAMPLE_WINDOW_START_MS, SAMPLE_AS_OF_MS - 10 * 24 * HOUR_MS);
    return {
      id: recordId("SO", index + 1),
      customer: companyName(random),
      destination: random.pick(MALAYSIAN_STATES).name,
      channel: random.pick<OrderRow["channel"]>(["Web", "Marketplace", "Phone", "Store"]),
      status,
      placedAt,
      itemCount: lineItems.reduce((sum, item): number => sum + item.quantity, 0),
      subtotal,
      shipping,
      total: subtotal + shipping,
      lineItems,
      stepsDone: STEPS_DONE[status],
      fulfilment: fulfilmentOf(random, placedAt, STEPS_DONE[status]),
    };
  });
}

/** The KPI strip: orders, revenue and the average order. */
function kpis(rows: readonly OrderRow[]): SampleKpiInput[] {
  const revenue = sumMinorUnits(rows.map((row): number => row.total));
  return [
    {
      id: "orders",
      label: "Orders",
      format: { type: "number" },
      value: { current: rows.length },
      source: { columnId: "total", aggregation: "count" },
    },
    {
      id: "revenue",
      label: "Order value",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: revenue },
      source: { columnId: "total", aggregation: "sum" },
    },
    {
      id: "averageOrder",
      label: "Average order",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      value: { current: rows.length === 0 ? 0 : revenue / rows.length },
      source: { columnId: "total", aggregation: "average" },
    },
  ];
}

/** Extra scenario E2's dataset. */
export const orderManagementDataset = defineSampleDataset<OrderRow>({
  scenario: {
    id: "order-management",
    number: "E2",
    title: "Order management",
    catalogue: "extra",
    entry: "DataTable",
    preset: "records",
  },
  mode: "eager",
  rowSchema: OrderRowSchema,
  rowId: (row): string => row.id,
  defaultSize: 80,
  maxSize: 1000,
  columns: [
    { id: "id", header: "Order", renderer: "text", pin: "left" },
    { id: "customer", header: "Customer", renderer: "text" },
    { id: "status", header: "Status", renderer: "status" },
    { id: "channel", header: "Channel", renderer: "badge" },
    { id: "placedAt", header: "Placed", renderer: "date", format: { type: "dateTime" } },
    { id: "itemCount", header: "Items", renderer: "number", format: { type: "number" }, aggregation: "sum" },
    {
      id: "subtotal",
      header: "Subtotal",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "shipping",
      header: "Shipping",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    {
      id: "total",
      header: "Total",
      renderer: "currency",
      format: { type: "currency", currency: SAMPLE_CURRENCY },
      aggregation: "sum",
    },
    { id: "stepsDone", header: "Fulfilment", renderer: "progress", variant: "bar", planned: "strip" },
    { id: "destination", header: "Ship to", renderer: "text" },
  ],
  generate,
  kpis,
});
