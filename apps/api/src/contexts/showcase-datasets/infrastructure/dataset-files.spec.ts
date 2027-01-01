import { TeamMemberRowSchema } from "@repo/contracts/showcase";

// The stored datasets themselves: every file of data/ loads, every size of it is served, its allow-list makes a grid
// catalog, and its first rows and workbook are still the ones the admin's seeded generators made. The fingerprints are
// pinned, so a change of the data (and of every screenshot of the showcase) is seen in review.
import { datasetCatalog } from "./dataset-catalog.js";
import { listDatasetFiles, readDatasetFile } from "./dataset-file.js";
import { FileDatasetRepository } from "./file-dataset-repository.js";
import { GENERATED_DATASETS } from "./generated/generated-datasets.js";
import { seedOf } from "./generated/sample-random.js";

const FOLDER = new URL("../data/", import.meta.url);

/** The fingerprint of each dataset: a hash of its first 100 rows and its workbook. */
const FINGERPRINTS: Readonly<Record<string, string>> = {
  "ad-campaign-performance": "61f3edfb",
  "agent-monitoring": "c9ba3c5f",
  "approval-queue": "0cdcc43c",
  "audit-log": "ad5cbe39",
  "brand-scorecard": "d5ff4579",
  "campaign-target-review": "2ead7b1e",
  "category-forecast": "63778b8b",
  "category-margin": "2b97c1d4",
  "compliance-tracker": "25401072",
  "customer-management": "1cad7209",
  "factory-scorecard": "ebfbe2d3",
  "family-budget": "6ba81182",
  "fourplex-pro-forma": "e96d720e",
  "freight-cargo-services": "a361c094",
  "hr-scorecard": "b153ee5d",
  "inventory-manager": "f5f84043",
  "invoice-manager": "fad4be3b",
  "job-schedule": "0f0a09fc",
  "order-management": "7c2f1ebc",
  "performance-matrix": "0677f367",
  "product-catalogue": "f4360fb6",
  "product-kpi-grid": "90be3d7d",
  "project-budget": "e56102e5",
  "project-management": "2616814c",
  "prospect-database": "29494989",
  "regional-store-pnl": "2795da41",
  "resource-planning": "81b92bb8",
  "retail-pnl-outlook": "a7f31e47",
  "revenue-analytics": "9e13fb1e",
  "risk-register": "7a25317c",
  "sales-to-target": "e786eeea",
  "scale-up-index": "ac8589c2",
  "service-visit-planner": "6443bc26",
  "slo-reliability-index": "a71058d7",
  "stock-mix": "6d94c2d9",
  "store-kpi-board": "029a0d88",
  "strategy-scorecard": "e076b825",
  "subscription-management": "2b541750",
  "supplier-quality-board": "8e53201d",
  "support-scorecard": "5ec8a686",
  "team-members": "8d92d5dc",
  "technician-capacity": "4e205225",
  "vendor-sla-scorecard": "ca6fd0e7",
  "wholesale-onboarding": "ff50452b",
};

describe("the stored showcase datasets", () => {
  const repository = new FileDatasetRepository(FOLDER, GENERATED_DATASETS);

  it("hold rows the admin's schemas read, from @repo/contracts/showcase", async () => {
    const members = await repository.find("team-members-2000");

    expect(members?.dataset.rows().map((row) => TeamMemberRowSchema.parse(row))).toHaveLength(2000);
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
});
