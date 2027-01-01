import { describe, expect, it } from "vite-plus/test";

import { WholesaleLineRowSchema } from "../showcase/index.js";

const DOOR = {
  id: "APP-0001-D1",
  parentId: "APP-0001",
  company: "Tawau outlet 1",
  contact: null,
  channel: null,
  queue: null,
  decision: null,
  terms: null,
  requestedCredit: null,
  creditLimit: null,
  riskScore: null,
  checks: null,
  submittedAt: null,
  state: "Sabah",
  monthlyVolume: 2_059_755,
  history: [],
};

describe("a wholesale review queue's lines", () => {
  it("read a door under its application, and an application at the top with its own fields", () => {
    expect(WholesaleLineRowSchema.parse(DOOR)).toEqual(DOOR);
    const application = {
      ...DOOR,
      id: "APP-0001",
      parentId: null,
      company: "Ankarvo Labs Pte Ltd",
      queue: "New",
      decision: "pending",
      checks: { registration: "yes", bankReference: "no", tradeReference: "na", halal: "yes" },
      state: null,
    };
    expect(WholesaleLineRowSchema.parse(application).queue).toBe("New");
  });

  it("refuse an empty parent id, another decision, or a volume below zero", () => {
    expect(WholesaleLineRowSchema.safeParse({ ...DOOR, parentId: "" }).success).toBe(false);
    expect(WholesaleLineRowSchema.safeParse({ ...DOOR, decision: "maybe" }).success).toBe(false);
    expect(WholesaleLineRowSchema.safeParse({ ...DOOR, monthlyVolume: -1 }).success).toBe(false);
  });
});
