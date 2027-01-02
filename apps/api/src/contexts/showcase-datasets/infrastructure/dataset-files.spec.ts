import { TeamMemberRowSchema, WHOLESALE_APPLICATION_COUNT, WholesaleLineRowSchema } from "@repo/contracts/showcase";
import {
  MobileApprovalRowSchema,
  MobileControlRowSchema,
  MobileCustomerRowSchema,
  MobileEmployeeRowSchema,
  MobileFileRowSchema,
  MobileInvoiceRowSchema,
  MobileLogRowSchema,
  MobileMetricRowSchema,
  MobileOrderRowSchema,
  MobileOrgNodeRowSchema,
  MobilePersonRowSchema,
  MobilePricedOrderRowSchema,
  MobileProductLineRowSchema,
  MobileProductRowSchema,
  MobileSectionRowSchema,
  MobileStaffRowSchema,
} from "@repo/contracts/showcase/mobile";

import { GetDatasetMetaHandler, GetDatasetMetaQuery } from "../application/queries/get-dataset-meta.js";
import { scoreRollUp } from "../domain/score-roll-up.js";
import { withVisitFigures } from "../domain/service-visit-plan.js";
// The stored datasets themselves: every file of data/ loads, every size of it is served, its allow-list makes a grid
// catalog, and its first rows and workbook are still the ones the admin's seeded generators made. The fingerprints are
// pinned, so a change of the data (and of every screenshot of the showcase) is seen in review.
import { datasetCatalog } from "./dataset-catalog.js";
import { listDatasetFiles, readDatasetFile } from "./dataset-file.js";
import { FileDatasetRepository } from "./file-dataset-repository.js";
import { GENERATED_DATASETS } from "./generated/generated-datasets.js";
import { seedOf } from "./generated/sample-random.js";
import { InMemoryDatasetGrid } from "./in-memory-dataset-grid.js";

const FOLDER = new URL("../data/", import.meta.url);

/** The fingerprint of each dataset: a hash of its first 100 rows and its workbook. */
const FINGERPRINTS: Readonly<Record<string, string>> = {
  "ad-campaign-performance": "61f3edfb",
  "agent-monitoring": "c9ba3c5f",
  "approval-queue": "0cdcc43c",
  "audit-log": "ad5cbe39",
  "brand-scorecard": "d5ff4579",
  "budget-lines": "4c70fe80",
  "campaign-target-review": "2ead7b1e",
  "category-forecast": "63778b8b",
  "category-margin": "ef5954fa",
  "cohort-retention": "e7f1b940",
  "compliance-tracker": "25401072",
  "crm-employees": "5d8613a6",
  "customer-management": "1cad7209",
  deployments: "cf438dd6",
  "document-sections": "e948a480",
  "factory-scorecard": "ebfbe2d3",
  "family-budget": "6ba81182",
  "file-entries": "debc0ab3",
  "file-type-files": "ab53b3fd",
  "fourplex-pro-forma": "e96d720e",
  "freight-cargo-services": "44a6c48a",
  "hr-scorecard": "b153ee5d",
  integrations: "2807fabc",
  "inventory-manager": "f5f84043",
  "invoice-manager": "fad4be3b",
  "job-schedule": "90631ceb",
  "line-shifts": "26a4e119",
  "mobile-approvals": "8c26bf93",
  "mobile-controls": "1269304c",
  "mobile-customers": "48fddc11",
  "mobile-employees": "1be83a73",
  "mobile-files": "074afa99",
  "mobile-invoices": "018b4cbf",
  "mobile-log-rows": "81a111e4",
  "mobile-many-sections": "7a5560ff",
  "mobile-metrics": "7e4fc63c",
  "mobile-orders": "0f32629d",
  "mobile-org": "c1dce845",
  "mobile-people": "cb54c1f3",
  "mobile-priced-orders": "b9ffa723",
  "mobile-product-lines": "f556a6ec",
  "mobile-products": "f3e5dadf",
  "mobile-sections": "bc9a557b",
  "mobile-staff": "57d1f838",
  "observations-finance": "0853b656",
  "observations-operations": "4908a666",
  "order-heatmap": "cc5b9731",
  "order-management": "7c2f1ebc",
  "order-line-items": "5ca842c5",
  "import-customers": "15f5ad03",
  "org-units": "7c6f4149",
  "performance-matrix": "0677f367",
  "pipeline-deals": "f2a9b747",
  "plan-features": "85044d57",
  "product-catalogue": "f4360fb6",
  "product-lines": "e87fcb51",
  "product-kpi-grid": "1cf2ca19",
  "project-budget": "e56102e5",
  "project-management": "2616814c",
  "proposal-outline": "2731db08",
  "prospect-database": "29494989",
  "quote-lines": "27a98761",
  "regional-sales": "a925ebd6",
  "regional-store-pnl": "2795da41",
  "resource-planning": "81b92bb8",
  "retail-pnl-outlook": "a7f31e47",
  "revenue-analytics": "9e13fb1e",
  "risk-register": "7a25317c",
  "sales-to-target": "e786eeea",
  "scale-up-index": "ac8589c2",
  "section-copies": "ee2a063c",
  "section-order": "d0656f75",
  "pricing-changes": "fab6a28b",
  "purchase-order-lines": "f80a5039",
  "background-jobs": "c480a427",
  "role-permissions": "073db57f",
  "section-due-dates": "10907e98",
  "section-revisions": "f6784200",
  "service-logs": "c78fa1f8",
  "service-probes": "0b533055",
  "service-visit-planner": "48242913",
  "slo-reliability-index": "a71058d7",
  "staff-directory": "f0ac8ae9",
  "staff-rota": "7042d4de",
  "stock-levels": "953d837f",
  "stock-allocations": "aba36329",
  "stock-mix": "6d94c2d9",
  "store-kpi-board": "029a0d88",
  "store-weekly-sales": "82b44b28",
  "stored-lines": "3dbae7e4",
  "strategy-scorecard": "e076b825",
  "subscription-management": "2b541750",
  "supplier-quality-board": "8e53201d",
  "support-scorecard": "5ec8a686",
  "team-members": "8d92d5dc",
  "technician-capacity": "f2eb0575",
  "vendor-sla-scorecard": "ca6fd0e7",
  "weekly-kpis": "8f0ca5bb",
  "wholesale-onboarding": "7b2c4718",
};

describe("the stored showcase datasets", () => {
  const repository = new FileDatasetRepository(FOLDER, GENERATED_DATASETS);

  it("hold rows the admin's schemas read, from @repo/contracts/showcase", async () => {
    const members = await repository.find("team-members-2000");

    expect(members?.dataset.rows().map((row) => TeamMemberRowSchema.parse(row))).toHaveLength(2000);
  });

  it.each([
    ["mobile-approvals", MobileApprovalRowSchema],
    ["mobile-controls", MobileControlRowSchema],
    ["mobile-customers", MobileCustomerRowSchema],
    ["mobile-employees", MobileEmployeeRowSchema],
    ["mobile-files", MobileFileRowSchema],
    ["mobile-invoices", MobileInvoiceRowSchema],
    ["mobile-log-rows", MobileLogRowSchema],
    ["mobile-many-sections", MobileSectionRowSchema],
    ["mobile-metrics", MobileMetricRowSchema],
    ["mobile-orders", MobileOrderRowSchema],
    ["mobile-org", MobileOrgNodeRowSchema],
    ["mobile-people", MobilePersonRowSchema],
    ["mobile-priced-orders", MobilePricedOrderRowSchema],
    ["mobile-product-lines", MobileProductLineRowSchema],
    ["mobile-products", MobileProductRowSchema],
    ["mobile-sections", MobileSectionRowSchema],
    ["mobile-staff", MobileStaffRowSchema],
  ])("hold rows of %s the phone's schema reads, from @repo/contracts/showcase/mobile", async (id, schema) => {
    const stored = await repository.find(id);
    const rows = stored?.dataset.rows() ?? [];

    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(schema.safeParse(row).success, id).toBe(true);
  });

  it("keep key figures that are what their rows give, so the API's working out changes no figure shown", async () => {
    const files = await Promise.all((await listDatasetFiles(FOLDER)).map(readDatasetFile));
    const describe = new GetDatasetMetaHandler(new FileDatasetRepository(FOLDER, GENERATED_DATASETS), new InMemoryDatasetGrid());
    const variants = files.flatMap((file) => file.variants);

    for (const variant of variants) {
      const meta = await describe.execute(new GetDatasetMetaQuery(variant.id));
      expect(meta.kpis, variant.id).toEqual(variant.kpis);
    }
    expect(variants.length).toBeGreaterThan(files.length);
  });

  it("are the datasets of the showcase, each with its pinned fingerprint", async () => {
    const files = await Promise.all((await listDatasetFiles(FOLDER)).map(readDatasetFile));

    expect(Object.fromEntries(files.map(({ id, fingerprint }) => [id, fingerprint]))).toEqual(FINGERPRINTS);
  });

  it("still hold the rows and workbook their fingerprint was taken of", async () => {
    for (const file of await Promise.all((await listDatasetFiles(FOLDER)).map(readDatasetFile))) {
      const stored = await repository.find(file.id);
      const rows = stored?.dataset.rows().slice(0, 100);
      const fingerprint = seedOf(JSON.stringify({ rows, workbook: file.workbook }))
        .toString(16)
        .padStart(8, "0");

      expect(fingerprint, file.id).toBe(file.fingerprint);
    }
  });

  it("read every stored calendar day as a date and every stored list as its values", async () => {
    const stores = await Promise.all((await listDatasetFiles(FOLDER)).map(readDatasetFile));
    const kinds = new Set<string>();
    for (const file of stores) {
      const dataset = (await repository.find(file.id))?.dataset;
      const catalog = dataset === undefined ? null : datasetCatalog(dataset);
      for (const field of file.fields.filter(({ kind }) => kind === "date" || kind === "multi")) {
        kinds.add(field.kind);
        const spec = catalog?.fields.get(field.name);
        const unread = dataset?.rows().filter((row) => {
          const stored = JSON.stringify(row[field.name] ?? null);
          const empty = stored === "null" || stored === "[]";
          return empty !== (spec?.read(row) === null);
        });

        expect(unread, `${file.id}.${field.name}`).toEqual([]);
      }
    }

    expect([...kinds].toSorted()).toEqual(["date", "multi"]);
  });

  it("serve every size under its own id, and make a grid catalog of their allow-list", async () => {
    for (const file of await Promise.all((await listDatasetFiles(FOLDER)).map(readDatasetFile))) {
      for (const variant of file.variants) {
        const stored = await repository.find(variant.id);

        expect(stored?.dataset.size, variant.id).toBe(variant.size);
        expect(stored === null ? null : datasetCatalog(stored.dataset).idField.name, variant.id).toBe(file.rowId);
      }
    }
  });

  it("hold the wholesale applications at the top, each door a child row, each volume its doors' sum", async () => {
    const lines = ((await repository.find("wholesale-onboarding"))?.dataset.rows() ?? []).map((row) =>
      WholesaleLineRowSchema.parse(row),
    );
    const applications = lines.filter((line) => line.parentId === null);

    expect(applications).toHaveLength(WHOLESALE_APPLICATION_COUNT);
    for (const application of applications) {
      const doors = lines.filter((line) => line.parentId === application.id);

      expect(doors.length, application.id).toBeGreaterThan(0);
      expect(
        doors.reduce((sum, door) => sum + door.monthlyVolume, 0),
        application.id,
      ).toBe(application.monthlyVolume);
    }
  });

  it("hold a scorecard whose every node above a KPI is its roll-up, scored by weight", async () => {
    const rows = (await repository.find("strategy-scorecard"))?.dataset.rows() ?? [];
    const rollUp = scoreRollUp("parentId", "id");

    expect(rows).toHaveLength(43);
    for (const kpi of rows.filter((row) => row["kind"] === "kpi")) {
      for (const node of rollUp.above(rows, kpi)) expect(rows, String(node["id"])).toContainEqual(node);
    }
  });

  it("hold visit plans whose coverage and counts are the visit plan's rule", async () => {
    const plan = await repository.find("service-visit-planner");
    const rows = plan?.dataset.rows() ?? [];

    expect(rows).toHaveLength(18);
    expect(rows.map(withVisitFigures)).toEqual(rows);
  });
});
