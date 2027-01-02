import { describe, expect, it } from "vite-plus/test";

import {
  DeploymentRowSchema,
  DocumentSectionRowSchema,
  DueSectionRowSchema,
  OrderedSectionRowSchema,
  PricingChangeRowSchema,
  PurchaseOrderLineRowSchema,
  ImportCustomerRowSchema,
  RolePermissionRowSchema,
  FileEntryRowSchema,
  FileTypeFileRowSchema,
  OrgUnitRowSchema,
  PlanFeatureRowSchema,
  ProposalSectionRowSchema,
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
  it("read a proposal section, one with its due day, and one with its place in a manual order", () => {
    expect(DocumentSectionRowSchema.parse(SECTION)).toEqual(SECTION);
    expect(DueSectionRowSchema.parse({ ...SECTION, dueOnEpochMs: 1_793_491_200_000 }).dueOnEpochMs).toBe(1_793_491_200_000);
    expect(OrderedSectionRowSchema.parse({ ...SECTION, order: 2 }).order).toBe(2);
    expect(OrderedSectionRowSchema.safeParse({ ...SECTION, order: 0 }).success).toBe(false);
    expect(SHOWCASE_EXAMPLES_CATALOGUE).toBe("example");
  });

  it("read a permission with each role's grant, and refuse one without the owner's", () => {
    const permission = {
      id: "orders.read",
      area: "Orders",
      permission: "View orders",
      viewer: true,
      editor: true,
      admin: true,
      owner: true,
    };
    expect(RolePermissionRowSchema.parse(permission)).toEqual(permission);
    expect(RolePermissionRowSchema.safeParse({ ...permission, owner: null }).success).toBe(false);
  });

  it("read a proposed change with no value before it, and refuse one of another decision", () => {
    const change = {
      id: "c-3",
      key: "plans.business.sso",
      kind: "added",
      before: null,
      after: "true",
      author: "Ben Ortega",
      decision: "pending",
    };
    expect(PricingChangeRowSchema.parse(change)).toEqual(change);
    expect(PricingChangeRowSchema.safeParse({ ...change, decision: "merged" }).success).toBe(false);
  });

  it("read a customer, and refuse one on another plan", () => {
    const customer = { id: "C-001", name: "Farah Aziz", email: "farah@example.com", plan: "business" };
    expect(ImportCustomerRowSchema.parse(customer)).toEqual(customer);
    expect(ImportCustomerRowSchema.safeParse({ ...customer, plan: "enterprise" }).success).toBe(false);
  });

  it("read a purchase order line, and refuse one of another supplier or of no units", () => {
    const line = {
      id: "PO-1001",
      item: "Steel brackets",
      supplier: "acme",
      quantity: 120,
      unitPrice: 1850,
      discount: 5,
      due: 1_800_000_000_000,
      tags: ["bulk"],
      urgent: false,
    };
    expect(PurchaseOrderLineRowSchema.parse(line)).toEqual(line);
    expect(PurchaseOrderLineRowSchema.safeParse({ ...line, supplier: "umbrella" }).success).toBe(false);
    expect(PurchaseOrderLineRowSchema.safeParse({ ...line, quantity: 0 }).success).toBe(false);
  });

  it("read an outline's chapter and a section under it, and refuse an empty parent id", () => {
    const chapter = {
      id: "approach",
      parentId: null,
      title: "Technical approach",
      pages: 41,
      owner: "Jamik Tashpulatov",
      position: 5,
    };
    expect(ProposalSectionRowSchema.parse(chapter)).toEqual(chapter);
    expect(ProposalSectionRowSchema.parse({ ...chapter, id: "design", parentId: "approach" }).parentId).toBe("approach");
    expect(ProposalSectionRowSchema.safeParse({ ...chapter, parentId: "" }).success).toBe(false);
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

  it("read a unit of the organisation with every unit under it, and refuse one of another kind", () => {
    const team = {
      id: "t-1",
      name: "Platform",
      kind: "Team",
      headcount: 1,
      children: [{ id: "p-1", name: "Aisha", kind: "Person", headcount: 1 }],
    };
    const department = { id: "d-1", name: "Engineering", kind: "Department", headcount: 1, children: [team] };

    expect(OrgUnitRowSchema.parse(department)).toEqual(department);
    expect(OrgUnitRowSchema.safeParse({ ...department, children: [{ ...team, kind: "Squad" }] }).success).toBe(false);
  });

  it("read an entry at the top of the drive, and a folder with no size", () => {
    const entry = {
      id: "readme",
      name: "README.md",
      kind: "document",
      sizeBytes: 3120,
      modifiedEpochMs: 1,
      parentId: null,
      folderRank: 1,
    };
    const folder = {
      id: "1",
      name: "Legal",
      kind: "folder",
      folderRank: 0,
      type: "Folder",
      items: 6,
      size: null,
      modifiedAtEpochMs: 1,
      owner: "Marco",
    };

    expect(FileEntryRowSchema.parse(entry)).toEqual(entry);
    expect(FileEntryRowSchema.safeParse({ ...entry, folderRank: 2 }).success).toBe(false);
    expect(FileTypeFileRowSchema.parse(folder)).toEqual(folder);
  });
});
