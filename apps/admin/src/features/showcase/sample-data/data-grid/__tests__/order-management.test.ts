import { describe, expect, it } from "vite-plus/test";

import { ORDER_FULFILMENT_STEPS, orderManagementDataset } from "../scenarios/order-management";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("extra scenario E2, Order management", () => {
  it("passes every dataset check", () => {
    checkDataset(orderManagementDataset);
  });

  it("totals line items exactly, and does the fulfilment steps in order", () => {
    for (const order of orderManagementDataset.rows().toArray()) {
      for (const item of order.lineItems) {
        expect(item.lineTotal).toBe(item.quantity * item.unitPrice);
      }
      expect(order.subtotal).toBe(order.lineItems.reduce((sum, item): number => sum + item.lineTotal, 0));
      expect(order.total).toBe(order.subtotal + order.shipping);
      expect(order.fulfilment.map((step): string => step.step)).toEqual(ORDER_FULFILMENT_STEPS);
      const done = order.fulfilment.flatMap((step): number[] => (step.at === null ? [] : [step.at]));
      expect(done).toHaveLength(order.stepsDone);
      expect(done.at(0)).toBe(order.placedAt);
      expect(done).toEqual(done.toSorted((left, right): number => left - right));
      // The steps not done are the last ones.
      expect(order.fulfilment.slice(order.stepsDone).every((step): boolean => step.at === null)).toBe(true);
    }
    expect(fingerprintOf(orderManagementDataset)).toMatchInlineSnapshot(`"7c2f1ebc"`);
  });
});
