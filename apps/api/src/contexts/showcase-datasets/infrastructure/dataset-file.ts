// The stored form of a showcase dataset (`../data/<id>.json`): what it serves, its allow-list, its presentation data,
// the sizes it is served at, and its rows, or none when a seeded generator makes them. A file that does not match stops
// the dataset from loading, so a mistake in the data is found by the first request and by the tests, not by a grid.
import { readdir, readFile } from "node:fs/promises";

import {
  GridFieldSchema,
  ShowcaseDatasetIdSchema,
  ShowcaseFieldSchema,
  ShowcaseRowSchema,
  ShowcaseScenarioSchema,
} from "@repo/contracts";
import { z } from "zod";

/** The most rows one variant of a dataset is served with. */
export const MAX_DATASET_ROWS = 100_000;

/** One size a dataset is served at, under its own id, with the key figures of those rows. */
const DatasetVariantSchema = z.strictObject({
  id: ShowcaseDatasetIdSchema,
  size: z.number().int().min(0).max(MAX_DATASET_ROWS),
  kpis: z.array(z.json()),
});

/** A dataset file. The first variant is the dataset itself, under the file's own id. */
export const DatasetFileSchema = z
  .strictObject({
    id: ShowcaseDatasetIdSchema,
    scenario: ShowcaseScenarioSchema,
    rowId: GridFieldSchema,
    /** The field that holds a row's parent id, when the rows form a tree (#51, D3); a page then holds one level. */
    parentField: GridFieldSchema.optional(),
    /** The number field that holds each row's place in a manual order, which only a move changes. */
    orderField: GridFieldSchema.optional(),
    /** A hash of the first rows and the workbook, which the tests pin so that screenshots never change. */
    fingerprint: z.string().regex(/^[0-9a-f]{8}$/u),
    /** Whether a seeded generator makes the rows, which are then left out of the file. */
    generated: z.boolean(),
    fields: z.array(ShowcaseFieldSchema).min(1),
    columns: z.array(z.json()),
    workbook: z.json(),
    variants: z.array(DatasetVariantSchema).min(1),
    rows: z.array(ShowcaseRowSchema).max(MAX_DATASET_ROWS),
  })
  .refine((file): boolean => file.variants.at(0)?.id === file.id, { error: "The first variant is the dataset itself" })
  .refine((file): boolean => file.generated || file.variants.every(({ size }): boolean => size <= file.rows.length), {
    error: "A variant has more rows than the file",
  });
export type DatasetFile = z.infer<typeof DatasetFileSchema>;

/** Reads and checks one dataset file. */
export async function readDatasetFile(file: URL): Promise<DatasetFile> {
  return DatasetFileSchema.parse(JSON.parse(await readFile(file, "utf8")));
}

/** The dataset files in a folder, by the name they are stored under. */
export async function listDatasetFiles(folder: URL): Promise<URL[]> {
  const names = await readdir(folder);
  return names
    .filter((name: string): boolean => name.endsWith(".json"))
    .toSorted()
    .map((name: string): URL => new URL(name, folder));
}
