import { describe, expect, it } from "vite-plus/test";

import { SUBSCRIPTION_SEAT_PRICES, subscriptionManagementDataset } from "../scenarios/subscription-management";
import { checkDataset, fingerprintOf } from "./dataset-checks";

describe("extra scenario E12, Subscription management", () => {
  it("passes every dataset check", () => {
    checkDataset(subscriptionManagementDataset);
  });

  it("works out MRR from seats and the plan's price, none for a cancelled subscription", () => {
    for (const subscription of subscriptionManagementDataset.rows().toArray()) {
      const expected = subscription.status === "cancelled" ? 0 : subscription.seats * SUBSCRIPTION_SEAT_PRICES[subscription.plan];
      expect(subscription.mrr).toBe(expected);
      expect(subscription.renewsOn > "2027-01-01").toBe(true);
    }
    const rows = subscriptionManagementDataset.rows().toArray();
    const kpis = subscriptionManagementDataset.kpis(rows);
    expect(kpis.find((kpi): boolean => kpi.id === "arr")?.value.current).toBe((kpis.at(0)?.value.current ?? 0) * 12);
    expect(fingerprintOf(subscriptionManagementDataset)).toMatchInlineSnapshot(`"2b541750"`);
  });
});
