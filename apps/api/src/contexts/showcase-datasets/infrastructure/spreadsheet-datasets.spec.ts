// The datasets of the showcase's Spreadsheet examples (#51): every stored row reads with the schema the admin's sheet
// parses it with, and only plain figures are in the allow-list: a column of formulas is worked out by the sheet, so
// the API never sorts or filters by it.
import { BudgetLineRowSchema, QuoteLineRowSchema, StoredLineRowSchema } from "@repo/contracts/showcase";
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
