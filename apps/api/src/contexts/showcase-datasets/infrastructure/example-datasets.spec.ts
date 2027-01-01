// The datasets of the showcase's numbered DataTable examples and recipes (#51): every row the API stores for them reads
// with the row schema the admin's example parses it with, from `@repo/contracts/showcase`, so the two never disagree.
import {
  CohortRowSchema,
  DeploymentRowSchema,
  DocumentSectionRowSchema,
  DueSectionRowSchema,
  EmployeeRowSchema,
  IntegrationRowSchema,
  LineShiftRowSchema,
  LogEntryRowSchema,
  ObservationRowSchema,
  OrderHourRowSchema,
  PlanFeatureRowSchema,
  RegionalSaleRowSchema,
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
  ["document-sections", DocumentSectionRowSchema, 20],
  ["document-sections-0", DocumentSectionRowSchema, 0],
  ["document-sections-3", DocumentSectionRowSchema, 3],
  ["document-sections-5", DocumentSectionRowSchema, 5],
  ["document-sections-6", DocumentSectionRowSchema, 6],
  ["document-sections-8", DocumentSectionRowSchema, 8],
  ["document-sections-12", DocumentSectionRowSchema, 12],
  ["section-copies", DocumentSectionRowSchema, 5000],
  ["section-due-dates", DueSectionRowSchema, 12],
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
];

describe("the showcase examples' stored datasets", () => {
  const repository = new FileDatasetRepository(FOLDER, GENERATED_DATASETS);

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
});
