// The datasets of the showcase's numbered DataTable examples and recipes (#51): every row the API stores for them reads
// with the row schema the admin's example parses it with, from `@repo/contracts/showcase`, so the two never disagree.
import {
  CohortRowSchema,
  DeploymentRowSchema,
  DocumentSectionRowSchema,
  DueSectionRowSchema,
  EmployeeRowSchema,
  FileEntryRowSchema,
  FileTypeFileRowSchema,
  IntegrationRowSchema,
  LineShiftRowSchema,
  LogEntryRowSchema,
  ObservationRowSchema,
  OrderedSectionRowSchema,
  OrderLineItemRowSchema,
  PricingChangeRowSchema,
  PurchaseOrderLineRowSchema,
  ImportCustomerRowSchema,
  BackgroundJobRowSchema,
  RolePermissionRowSchema,
  OrderHourRowSchema,
  OrgUnitRowSchema,
  PipelineDealRowSchema,
  PlanFeatureRowSchema,
  ProposalSectionRowSchema,
  RegionalSaleRowSchema,
  SectionRevisionRowSchema,
  ServiceProbeRowSchema,
  StaffMemberRowSchema,
  StockItemRowSchema,
  StoreWeeklySalesRowSchema,
  WeeklyKpiRowSchema,
} from "@repo/contracts/showcase";
import { describe, expect, it } from "vite-plus/test";
import type { z } from "zod";

import { FileDatasetRepository } from "./file-dataset-repository.js";
import { GENERATED_DATASETS } from "./generated/generated-datasets.js";

const FOLDER = new URL("../data/", import.meta.url);

/** Each example dataset, its row schema and how many rows it holds. */
const EXAMPLE_DATASETS: readonly (readonly [string, z.ZodType, number])[] = [
  ["document-sections", OrderedSectionRowSchema, 20],
  ["document-sections-0", OrderedSectionRowSchema, 0],
  ["document-sections-3", OrderedSectionRowSchema, 3],
  ["document-sections-5", OrderedSectionRowSchema, 5],
  ["document-sections-6", OrderedSectionRowSchema, 6],
  ["document-sections-8", OrderedSectionRowSchema, 8],
  ["document-sections-12", OrderedSectionRowSchema, 12],
  ["document-sections-actions", OrderedSectionRowSchema, 20],
  ["document-sections-bulk", OrderedSectionRowSchema, 20],
  ["document-sections-drafts", OrderedSectionRowSchema, 5],
  ["document-sections-kitchen-sink", OrderedSectionRowSchema, 20],
  ["section-copies", DocumentSectionRowSchema, 5000],
  ["section-due-dates", DueSectionRowSchema, 12],
  ["section-order", OrderedSectionRowSchema, 6],
  ["purchase-order-lines", PurchaseOrderLineRowSchema, 5],
  ["order-line-items", OrderLineItemRowSchema, 249],
  ["role-permissions", RolePermissionRowSchema, 5],
  ["background-jobs", BackgroundJobRowSchema, 5],
  ["pricing-changes", PricingChangeRowSchema, 5],
  ["import-customers", ImportCustomerRowSchema, 2],
  ["store-weekly-sales", StoreWeeklySalesRowSchema, 40],
  ["regional-sales", RegionalSaleRowSchema, 48],
  ["observations-operations", ObservationRowSchema, 4],
  ["observations-finance", ObservationRowSchema, 4],
  ["cohort-retention", CohortRowSchema, 6],
  ["plan-features", PlanFeatureRowSchema, 6],
  ["stock-levels", StockItemRowSchema, 6],
  ["crm-employees", EmployeeRowSchema, 8],
  ["deployments", DeploymentRowSchema, 6],
  ["order-heatmap", OrderHourRowSchema, 10],
  ["weekly-kpis", WeeklyKpiRowSchema, 5],
  ["service-logs", LogEntryRowSchema, 36],
  ["line-shifts", LineShiftRowSchema, 5],
  ["integrations", IntegrationRowSchema, 4],
  ["section-revisions", SectionRevisionRowSchema, 60],
  ["service-probes", ServiceProbeRowSchema, 5],
  ["file-entries", FileEntryRowSchema, 9],
  ["org-units", OrgUnitRowSchema, 3],
  ["proposal-outline", ProposalSectionRowSchema, 10],
  ["file-type-files", FileTypeFileRowSchema, 15],
  ["staff-directory", StaffMemberRowSchema, 12],
  ["pipeline-deals", PipelineDealRowSchema, 14],
];

describe("the showcase examples' stored datasets", () => {
  const repository = new FileDatasetRepository(FOLDER, GENERATED_DATASETS);

  /** The fields the search of dataset `id` reads. */
  async function searched(id: string): Promise<readonly string[]> {
    return ((await repository.find(id))?.dataset.fields ?? []).filter(({ searchable }) => searchable).map(({ name }) => name);
  }

  it.each(EXAMPLE_DATASETS)("%s holds rows its example's schema reads", async (id, schema, size) => {
    const rows = (await repository.find(id))?.dataset.rows() ?? [];

    expect(rows.map((row) => schema.parse(row))).toEqual(rows);
    expect(rows).toHaveLength(size);
  });

  it("serves a proposal's sections, searchable and counted by status, type and reviewer", async () => {
    const meta = (await repository.find("document-sections"))?.dataset;
    const fields = meta?.fields.filter(({ facetable }) => facetable).map(({ name }) => name);

    expect(fields).toEqual(["type", "status", "target", "limit", "reviewer"]);
  });

  it("keeps the sections of example 7, and the proposal sections, in a manual order, which a move changes", async () => {
    const dataset = (await repository.find("section-order"))?.dataset;

    expect(dataset?.orderField).toBe("order");
    expect(dataset?.rows().map((row) => row["order"])).toEqual([1, 2, 3, 4, 5, 6]);
    expect((await repository.find("document-sections"))?.dataset.orderField).toBe("order");
    expect((await repository.find("section-copies"))?.dataset.orderField).toBeNull();
  });

  it("lets the search read only the fields a recipe searches", async () => {
    expect(await searched("service-logs")).toEqual(["message", "requestId"]);
    expect(await searched("deployments")).toEqual(["branch", "commit"]);
  });
});
