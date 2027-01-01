import { describe, expect, it } from "vite-plus/test";

import {
  DeploymentRowSchema,
  DocumentSectionRowSchema,
  DueSectionRowSchema,
  PlanFeatureRowSchema,
  SHOWCASE_EXAMPLES_CATALOGUE,
} from "../showcase/index.js";

const SECTION = {
  id: "s-1",
  header: "Cover page",
  type: "Cover page",
  status: "In Process",
  target: 18,
  limit: 5,
  reviewer: "Eddie Lake",
};

describe("the showcase examples' rows", () => {
  it("read a proposal section, and one with its due day", () => {
    expect(DocumentSectionRowSchema.parse(SECTION)).toEqual(SECTION);
    expect(DueSectionRowSchema.parse({ ...SECTION, dueOnEpochMs: 1_793_491_200_000 }).dueOnEpochMs).toBe(1_793_491_200_000);
    expect(SHOWCASE_EXAMPLES_CATALOGUE).toBe("example");
  });

  it("refuse a section of another status, or a page count below zero", () => {
    expect(DocumentSectionRowSchema.safeParse({ ...SECTION, status: "Archived" }).success).toBe(false);
    expect(DocumentSectionRowSchema.safeParse({ ...SECTION, target: -1 }).success).toBe(false);
  });

  it("read a deployment that has not finished, and a plan that offers a feature in words", () => {
    const building = {
      id: "d-1",
      project: "web",
      environment: "preview",
      branch: "main",
      commit: "a1b2c3d",
      state: "building",
      startedAtEpochMs: 1_793_491_200_000,
    };

    expect(DeploymentRowSchema.parse(building)).toEqual(building);
    expect(
      PlanFeatureRowSchema.parse({
        id: "seats",
        feature: "Seats",
        plans: { starter: "3", team: "20", business: "100", enterprise: "Unlimited" },
      }).plans.enterprise,
    ).toBe("Unlimited");
  });
});
