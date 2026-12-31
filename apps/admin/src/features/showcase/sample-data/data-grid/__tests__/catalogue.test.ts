import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vite-plus/test";

import { SAMPLE_CURRENCY, SAMPLE_LOCALE, SAMPLE_SCENARIOS } from "../index";

/** Spec §8's 30 ReUI Advanced blocks, in the catalogue's order. */
const ADVANCED_TITLES = [
  "Ad Campaign Performance",
  "Regional Store P&L",
  "Campaign Target Review",
  "SLO Reliability Index",
  "Wholesale Onboarding",
  "Stock Mix",
  "Fourplex Pro Forma",
  "Product KPI Grid",
  "Service Visit Planner",
  "Technician Capacity",
  "Factory Scorecard",
  "Freight & Cargo Services",
  "HR Scorecard",
  "Strategy Scorecard",
  "Retail P&L Outlook",
  "Store KPI Board",
  "Support Scorecard",
  "Supplier Quality Board",
  "Category Forecast",
  "Scale-up Index",
  "Sales to Target",
  "Job Schedule",
  "Prospect Database",
  "Category Margin",
  "Brand Scorecard",
  "Project Budget",
  "Invoice Manager",
  "Family Budget",
  "Inventory Manager",
  "Vendor SLA Scorecard",
];

/** Spec §8.2's 12 extra presets, in its order. */
const EXTRA_TITLES = [
  "Customer management",
  "Order management",
  "Product catalogue",
  "Revenue analytics",
  "Project management",
  "Resource planning",
  "Audit log",
  "Approval queue",
  "Risk register",
  "Compliance tracker",
  "Agent monitoring",
  "Subscription management",
];

const HERE = path.dirname(new URL(import.meta.url).pathname);
const SHOWCASE = path.resolve(HERE, "../../..");
const APP_SOURCE = path.resolve(SHOWCASE, "../..");

/** Every TypeScript file under a folder. */
function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry): string[] => {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(full);
    }
    return /\.tsx?$/u.test(entry.name) ? [full] : [];
  });
}

describe("the scenario catalogue", () => {
  it("holds the 30 Advanced scenarios and the 12 extra ones, in order, numbered 1…30 and E1…E12", () => {
    expect(SAMPLE_SCENARIOS.map((scenario): string => scenario.title)).toEqual([...ADVANCED_TITLES, ...EXTRA_TITLES]);
    expect(SAMPLE_SCENARIOS.map((scenario): string => scenario.number)).toEqual([
      ...ADVANCED_TITLES.map((_, index): string => String(index + 1)),
      ...EXTRA_TITLES.map((_, index): string => `E${String(index + 1)}`),
    ]);
    expect(SAMPLE_SCENARIOS.filter((scenario): boolean => scenario.catalogue === "advanced")).toHaveLength(30);
    expect(new Set(SAMPLE_SCENARIOS.map((scenario): string => scenario.id)).size).toBe(42);
  });

  it("names each scenario after its dataset file", () => {
    const files = readdirSync(path.resolve(HERE, "../scenarios")).map((file): string => file.replace(/\.ts$/u, ""));
    expect(SAMPLE_SCENARIOS.map((scenario): string => scenario.id).toSorted()).toEqual(files.toSorted());
  });

  it("puts the planning scenarios on the Spreadsheet and the rest on the DataTable", () => {
    const spreadsheets = SAMPLE_SCENARIOS.filter((scenario): boolean => scenario.entry === "Spreadsheet");
    expect(spreadsheets.map((scenario): string => scenario.number)).toEqual(["6", "7", "15", "28"]);
    for (const scenario of spreadsheets) {
      expect(scenario.preset).toBe("planning");
    }
  });

  it("uses en-MY and MYR (answer 27)", () => {
    expect([SAMPLE_LOCALE, SAMPLE_CURRENCY]).toEqual(["en-MY", "MYR"]);
  });

  it("stays in the showcase (answer 25): only the showcase feature imports it, and its index does not export it", () => {
    const outside = sourceFiles(APP_SOURCE).filter(
      (file): boolean => !file.startsWith(SHOWCASE + path.sep) && readFileSync(file, "utf8").includes("sample-data"),
    );
    expect(outside).toEqual([]);
    expect(readFileSync(path.join(SHOWCASE, "index.ts"), "utf8")).not.toContain("sample-data");
  });
});
