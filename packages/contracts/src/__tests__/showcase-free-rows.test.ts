import { describe, expect, it } from "vite-plus/test";

import {
  CatalogueRowSchema,
  ORDER_FULFILMENT_STEPS,
  OrderLineItemRowSchema,
  OrderRowSchema,
  PERFORMANCE_MATRIX_WEEKS,
  PerformanceMatrixRowSchema,
  TEAM_MEMBER_DEPARTMENTS,
} from "../showcase/index.js";

const PERSON = { id: "PER-0001", name: "Aina Rahman", initials: "AR", team: "Data", scores: { "2026-01-05": 80 }, total: 80 };

const ORDER = {
  id: "SO-00001",
  customer: "Orthavi Foods",
  destination: "Selangor",
  channel: "Web",
  status: "paid",
  placedAt: 1_700_000_000_000,
  itemCount: 1,
  subtotal: 5000,
  shipping: 800,
  total: 5800,
  lineItems: [{ sku: "KT-001", product: "Pandan Kettle", quantity: 1, unitPrice: 5000, lineTotal: 5000 }],
  stepsDone: 2,
  fulfilment: ORDER_FULFILMENT_STEPS.map((step, index): { readonly step: string; readonly at: number | null } => ({
    step,
    at: index < 2 ? 1_700_000_000_000 : null,
  })),
};

const PRODUCT = {
  id: "PRD-001",
  parentId: null,
  depth: 0,
  sku: "KT-001",
  name: "Pandan Kettle",
  category: "Kitchen",
  colour: null,
  size: null,
  price: 5000,
  stock: 12,
  status: "active",
  updatedAt: 1_700_000_000_000,
};

describe("the free and extra showcase datasets' rows", () => {
  it("read a person of the performance matrix, and refuse a score above 100", () => {
    expect(PerformanceMatrixRowSchema.parse(PERSON)).toEqual(PERSON);
    expect(PerformanceMatrixRowSchema.safeParse({ ...PERSON, scores: { "2026-01-05": 101 } }).success).toBe(false);
  });

  it("name the matrix's 36 weeks by their Mondays, from 5 January 2026", () => {
    expect(PERFORMANCE_MATRIX_WEEKS).toHaveLength(36);
    expect(PERFORMANCE_MATRIX_WEEKS.at(0)).toBe("2026-01-05");
    expect(PERFORMANCE_MATRIX_WEEKS.at(1)).toBe("2026-01-12");
    expect(PERFORMANCE_MATRIX_WEEKS.at(-1)).toBe("2026-09-07");
  });

  it("read an order with its lines and steps, and refuse one of another status", () => {
    expect(OrderRowSchema.parse(ORDER)).toEqual(ORDER);
    expect(OrderRowSchema.safeParse({ ...ORDER, status: "lost" }).success).toBe(false);
    expect(OrderRowSchema.safeParse({ ...ORDER, fulfilment: [] }).success).toBe(false);
  });

  it("read a line of an order on its own, and refuse one without its order", () => {
    const line = { id: "SO-00001-1", orderId: "SO-00001", line: 1, ...ORDER.lineItems.at(0) };
    expect(OrderLineItemRowSchema.parse(line)).toEqual(line);
    expect(OrderLineItemRowSchema.safeParse({ ...line, orderId: "" }).success).toBe(false);
  });

  it("read a product, and refuse a variant deeper than one level", () => {
    expect(CatalogueRowSchema.parse(PRODUCT)).toEqual(PRODUCT);
    expect(CatalogueRowSchema.safeParse({ ...PRODUCT, depth: 2 }).success).toBe(false);
  });

  it("list the directory's departments with their teams, each once", () => {
    const names = TEAM_MEMBER_DEPARTMENTS.map((department): string => department.name);
    expect(names).toEqual(["Engineering", "Design", "Sales", "Operations", "Support"]);
    expect(new Set(TEAM_MEMBER_DEPARTMENTS.flatMap((department): readonly string[] => department.teams)).size).toBe(10);
  });
});
