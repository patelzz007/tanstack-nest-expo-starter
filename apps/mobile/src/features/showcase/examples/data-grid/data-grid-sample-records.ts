// The records the larger DataGrid examples work over, beside the sample people: employees with balances (the CRUD,
// footer and pinning examples), orders with line items (the sub-table), a department tree, a product sheet, long
// lists (virtualised rows, an infinite feed, column virtualisation) and the product lines of the formatting example.
// The rows live in the API (`mobile-*` datasets, #51), which sorts, filters, searches and pages them; here are only
// their schemas (how a row from the API is read) and how their values read.

import { CurrencyFormatSpecSchema, formatCurrencyValue, formatResultText } from "@repo/ui-kit-logic";
import { z } from "zod";

import type { ShowcaseRowParser } from "../../application/showcase-datasets";
import type { NonEmpty } from "../example-support";

// ── Employees ──────────────────────────────────────────────────────────────

export const EMPLOYEE_STATUSES: NonEmpty<EmployeeStatus> = ["Active", "Inactive", "Pending", "Blocked"];

const MobileEmployeeStatusSchema = z.enum(["Active", "Inactive", "Pending", "Blocked"]);
export type EmployeeStatus = z.output<typeof MobileEmployeeStatusSchema>;

/** An employee as the API sends one (`mobile-employees`, 48 of them; `mobile-employees-12`, the first 12). */
export const EMPLOYEE_ROWS = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.string(),
  status: MobileEmployeeStatusSchema,
  balance: z.number(),
  transactions: z.number(),
});
export type Employee = z.output<typeof EMPLOYEE_ROWS>;

/** All 48 employees: the server-side example's. */
export const EMPLOYEES_DATASET = "mobile-employees";
/** The first 12: the pinning and status examples'. */
export const EMPLOYEES_12_DATASET = "mobile-employees-12";
/** The first 12 again, for the CRUD examples alone: a removal there leaves the other examples' rows as they are. */
export const EMPLOYEES_CRUD_DATASET = "mobile-employees-crud";
/** The first 6: the footer examples', whose figures are the API's over every row they show. */
export const EMPLOYEES_6_DATASET = "mobile-employees-6";

/** An employee's id, which the grid tracks rows by. */
export function employeeId(employee: Employee): string {
  return employee.id;
}

/** US dollars with the currency's symbol, the shared money format's default. */
const USD = CurrencyFormatSpecSchema.parse({});

/** An amount as US dollars, e.g. `$1,234.50`: whole cents through the data grid's shared money formatter. */
export function formatUsd(amount: number): string {
  return formatResultText(formatCurrencyValue(Math.round(amount * 100), "USD", USD, "en-US"), "");
}

// ── Summary statistics ─────────────────────────────────────────────────────

/** A column's total, lowest, highest and mean, as the API worked them out. */
export interface Summary {
  readonly sum: number;
  readonly min: number;
  readonly max: number;
  readonly average: number;
}

/** The footers' figures of the employees shown: each column's summary, how many there are and how many are active. */
export interface EmployeeFigures {
  readonly balance: Summary;
  readonly transactions: Summary;
  readonly count: number;
  readonly active: number;
}

/** A column's summary out of the API's figures by `field:aggregation` (zero for a figure it gave none of). */
export function summaryOf(figures: ReadonlyMap<string, number>, field: string): Summary {
  return {
    sum: figures.get(`${field}:sum`) ?? 0,
    min: figures.get(`${field}:min`) ?? 0,
    max: figures.get(`${field}:max`) ?? 0,
    average: figures.get(`${field}:average`) ?? 0,
  };
}

// ── Orders ─────────────────────────────────────────────────────────────────

const OrderItemSchema = z.object({
  id: z.string(),
  product: z.string(),
  category: z.string(),
  price: z.number(),
  quantity: z.number(),
});
export type OrderItem = z.output<typeof OrderItemSchema>;

const MobileOrderStatusSchema = z.enum(["Paid", "Shipped", "Pending", "Refunded"]);
export type OrderStatus = z.output<typeof MobileOrderStatusSchema>;

/** An order as the API sends one (`mobile-orders`): its line items ride along, its total is the server's. */
export const ORDER_ROWS = z.object({
  id: z.string(),
  number: z.string(),
  customer: z.string(),
  status: MobileOrderStatusSchema,
  items: z.array(OrderItemSchema),
  total: z.number(),
});
export type Order = z.output<typeof ORDER_ROWS>;

export const ORDERS_DATASET = "mobile-orders";

// ── A department tree ──────────────────────────────────────────────────────

/**
 * One node of the organisation as the API sends it (`mobile-org`): a row with its parent's id (`null` for a
 * department) and how many children it has, so a branch is a query for the rows whose parent it is.
 */
export const ORG_ROWS = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(["department", "team", "member"]),
  role: z.string().nullable(),
  parentId: z.string().nullable(),
  children: z.number(),
});
export type OrgNode = z.output<typeof ORG_ROWS>;

export const ORG_DATASET = "mobile-org";

// ── A product sheet ────────────────────────────────────────────────────────

export type ProductStatus = "In stock" | "Low stock" | "Sold out";

/** A product as the API sends one (`mobile-products`); its name, stock and price can be changed. */
export const PRODUCT_ROWS = z.object({
  id: z.string(),
  sku: z.string(),
  name: z.string(),
  stock: z.number(),
  price: z.number(),
});
export type Product = z.output<typeof PRODUCT_ROWS>;

export const PRODUCTS_DATASET = "mobile-products";

const LOW_STOCK = 10;

/** A product's status from its stock: none is sold out, under ten is low. */
export function productStatus(stock: number): ProductStatus {
  return stock <= 0 ? "Sold out" : stock < LOW_STOCK ? "Low stock" : "In stock";
}

/** A typed number from a cell's text ("1,200", " 8 "), or `undefined` when it is not one. */
export function parseCount(raw: string): number | undefined {
  const text = raw.replaceAll(",", "").trim();
  const value = Number(text);
  return text === "" || !Number.isFinite(value) ? undefined : value;
}

// ── Long lists ─────────────────────────────────────────────────────────────

/** A numbered row of a long list as the API sends one (`mobile-log-rows`, 200; `mobile-log-rows-60`, the feed's). */
export const LOG_ROWS = z.object({
  id: z.string(),
  index: z.number(),
  name: z.string(),
  email: z.string(),
  balance: z.number(),
});
export type LogRow = z.output<typeof LOG_ROWS>;

export const LOG_ROWS_DATASET = "mobile-log-rows";
export const FEED_DATASET = "mobile-log-rows-60";

/** A log row's id, which the grid tracks rows by. */
export function logRowId(row: LogRow): string {
  return row.id;
}

// ── A metric matrix ────────────────────────────────────────────────────────

export const METRIC_COLUMN_COUNT = 36;

/** The metric fields, `m1` to `m36`, in order. */
export const METRIC_FIELDS: readonly string[] = Array.from(
  { length: METRIC_COLUMN_COUNT },
  (_, column: number): string => `m${String(column + 1)}`,
);

/** A row of the matrix: its position and its 36 metrics, in field order. */
export interface MetricRow {
  readonly id: string;
  readonly index: number;
  readonly metrics: readonly number[];
}

const MetricRowBaseSchema = z.object({ id: z.string(), index: z.number() });
const MetricValueSchema = z.number();

/** Reads a row of `mobile-metrics` (1,000 rows by 36 metrics) into its position and its metrics. */
export const METRIC_ROWS: ShowcaseRowParser<MetricRow> = {
  parse: (row): MetricRow => ({
    ...MetricRowBaseSchema.parse(row),
    metrics: METRIC_FIELDS.map((field: string): number => MetricValueSchema.parse(row[field])),
  }),
};

export const METRICS_DATASET = "mobile-metrics";
