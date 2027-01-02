// The datasets of the showcase's Spreadsheet examples (#51): every stored row reads with the schema the admin's sheet
// parses it with, and only plain figures are in the allow-list: a column of formulas is worked out by the sheet, so
// the API never sorts or filters by it. A workbook scenario's dataset also describes a workbook the contracts read,
// whose checks each name a cell of its sheet.
import {
  BudgetLineRowSchema,
  CategoryForecastRowSchema,
  FamilyBudgetLineSchema,
  FourplexLineSchema,
  ProductLineRowSchema,
  ProjectBudgetRowSchema,
  QuoteLineRowSchema,
  RetailPnlLineSchema,
  ShowcaseWorkbookSchema,
  StaffWeekRowSchema,
  StockAllocationRowSchema,
  StockMixRowSchema,
  StoredLineRowSchema,
} from "@repo/contracts/showcase";
import { describe, expect, it } from "vite-plus/test";
import type { z } from "zod";

import { FileDatasetRepository } from "./file-dataset-repository.js";
import { GENERATED_DATASETS } from "./generated/generated-datasets.js";

const FOLDER = new URL("../data/", import.meta.url);

/** Each Spreadsheet dataset, its row schema, how many rows it holds and the fields a sheet may sort and filter. */
const SHEET_DATASETS: readonly (readonly [string, z.ZodType, number, readonly string[]])[] = [
  ["budget-lines", BudgetLineRowSchema, 8, ["id", "item", "category", "quantity", "unitPrice"]],
  ["quote-lines", QuoteLineRowSchema, 7, ["id", "item", "total"]],
  ["stored-lines", StoredLineRowSchema, 3, ["id", "item", "quantity", "unitPrice", "total"]],
  ["product-lines", ProductLineRowSchema, 12, ["id", "sku", "name", "category", "restockOn", "stock", "price", "status"]],
  ["stock-allocations", StockAllocationRowSchema, 6, ["id", "sku", "warehouse", "onHand", "allocated", "reserved"]],
  ["staff-rota", StaffWeekRowSchema, 4, ["id", "name", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]],
];

describe("the showcase Spreadsheet examples' stored datasets", () => {
  const repository = new FileDatasetRepository(FOLDER, GENERATED_DATASETS);

  it.each(SHEET_DATASETS)("%s holds rows its sheet's schema reads", async (id, schema, size, fields) => {
    const dataset = (await repository.find(id))?.dataset;
    const rows = dataset?.rows() ?? [];

    expect(rows.map((row) => schema.parse(row))).toEqual(rows);
    expect(rows).toHaveLength(size);
    expect(dataset?.fields.map(({ name }) => name)).toEqual(fields);
  });
});

/** Each workbook scenario's dataset, its row schema and how many rows it holds. */
const WORKBOOK_DATASETS: readonly (readonly [string, z.ZodType, number])[] = [
  ["stock-mix", StockMixRowSchema, 16],
  ["fourplex-pro-forma", FourplexLineSchema, 18],
  ["retail-pnl-outlook", RetailPnlLineSchema, 18],
  ["category-forecast", CategoryForecastRowSchema, 18],
  ["project-budget", ProjectBudgetRowSchema, 32],
  ["family-budget", FamilyBudgetLineSchema, 26],
];

describe("the showcase workbook scenarios' stored datasets", () => {
  const repository = new FileDatasetRepository(FOLDER, GENERATED_DATASETS);

  it.each(WORKBOOK_DATASETS)("%s holds rows and a workbook the contracts read", async (id, schema, size) => {
    const found = await repository.find(id);
    const rows = found?.dataset.rows() ?? [];
    const workbook = ShowcaseWorkbookSchema.parse(found?.presentation.workbook);

    expect(rows.map((row) => schema.parse(row))).toEqual(rows);
    expect(rows).toHaveLength(size);
    for (const check of workbook.checks) {
      const sheet = workbook.sheets.find(({ id: sheetId }) => sheetId === check.sheetId);
      expect(sheet?.rowIds, check.label).toContain(check.rowId);
      expect(sheet?.columnIds, check.label).toContain(check.columnId);
    }
  });
});

describe("the sheets that save to the API (D22)", () => {
  const repository = new FileDatasetRepository(FOLDER, GENERATED_DATASETS);

  it("reads the quote's workbook sheet as its lines, an empty figure as none", async () => {
    const found = await repository.find("quote-lines");
    const lines = (found?.dataset.rows() ?? []).map((row) =>
      Object.fromEntries(Object.entries(row).map(([field, value]) => [field, value === "" ? null : value])),
    );

    expect(found?.workbook?.rows("quote")).toEqual(lines);
  });

  it("keeps a draft of the budget's first four lines, whose fields a sheet edits, apart from the budget", async () => {
    const draft = await repository.find("budget-lines-draft");
    const budget = await repository.find("budget-lines");

    expect(draft?.dataset.rows()).toEqual(budget?.dataset.rows().slice(0, 4));
    expect(draft?.dataset.fields.filter(({ editable }) => editable).map(({ name }) => name)).toEqual([
      "item",
      "category",
      "quantity",
      "unitPrice",
    ]);
    expect(draft?.dataset).not.toBe(budget?.dataset);
  });
});
