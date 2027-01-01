// What the business scenarios' tests serve (#51): the rows and key figures the API stores for a scenario's dataset
// (read from its data file, not imported), behind a stand-in for the API that pages, counts and changes them. The
// stand-in pages with the free examples' small query reader; a change it is sent is kept, so the table shows it when
// it reads again, as it would from the API. The API's own tests check its semantics in full.

import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  type GridFacet,
  type GridFacets,
  type GridFacetValue,
  type ShowcaseDatasetMeta,
  ShowcaseFieldSchema,
  type ShowcaseRow,
  type ShowcaseRowsChanged,
  type ShowcaseRowVersion,
  ShowcaseScenarioSchema,
} from "@repo/contracts";
import { z } from "zod";

import type {
  AskedChange,
  AskedChangeMatching,
  AskedFacets,
  AskedQuery,
  ShowcaseAnswer,
  ShowcaseAnswers,
} from "../../../../../../test/showcase/fake-showcase-api";
import { analyticsOf, exportOf } from "../../../../../../test/showcase/stored-analytics";
import { matchRows, pageOf } from "./data-table-free-fixtures";

// The tests run from the admin app's folder.
const DATA_FOLDER = join(process.cwd(), "..", "api", "src", "contexts", "showcase-datasets", "data");

/** A stored dataset file, as far as the tests read it. */
const StoredFileSchema = z.object({
  id: z.string(),
  scenario: ShowcaseScenarioSchema,
  rowId: z.string(),
  fields: z.array(ShowcaseFieldSchema),
  columns: z.array(z.json()),
  workbook: z.json(),
  variants: z.array(z.object({ id: z.string(), size: z.number().int(), kpis: z.array(z.json()) })),
  rows: z.array(z.record(z.string(), z.json())),
});
type StoredFile = z.output<typeof StoredFileSchema>;

/** The file the API stores `datasetId` in. */
function storedFile(datasetId: string): StoredFile {
  return StoredFileSchema.parse(JSON.parse(readFileSync(join(DATA_FOLDER, `${datasetId}.json`), "utf8")));
}

/** The rows the API stores for `datasetId`, read with the table's row schema. */
export function storedRows<TRow>(datasetId: string, schema: { parse(row: ShowcaseRow): TRow }): readonly TRow[] {
  return storedFile(datasetId).rows.map((row: ShowcaseRow): TRow => schema.parse(row));
}

/** The description the API gives of `datasetId`: its fields, its key figures and its size. */
export function storedMeta(datasetId: string): ShowcaseDatasetMeta {
  const { rowId, fields, scenario, columns, workbook, variants } = storedFile(datasetId);
  const variant = variants.find(({ id }): boolean => id === datasetId);
  return {
    id: datasetId,
    rowId,
    total: variant?.size ?? 0,
    fields,
    scenario,
    columns,
    kpis: variant?.kpis ?? [],
    workbook,
  };
}

/** The values of `field` among `rows`, with how many rows hold each, as the API counts them. */
export function facetOf(rows: readonly ShowcaseRow[], field: string): GridFacet {
  const counts = new Map<string | number | boolean | null, number>();
  for (const row of rows) {
    const value = z
      .union([z.string(), z.number(), z.boolean()])
      .nullable()
      .catch(null)
      .parse(Object.hasOwn(row, field) ? row[field] : null);
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return { field, values: [...counts].map(([value, count]): GridFacetValue => ({ value, count })), otherCount: 0 };
}

/** A stand-in for the API of one dataset, and the rows it holds now. */
export interface ServedDataset {
  readonly answer: ShowcaseAnswer;
  readonly answers: ShowcaseAnswers;
  /** The rows as they are now, changes included. */
  readonly rows: () => readonly ShowcaseRow[];
  /** Each change of all matching rows it was sent, in order. */
  readonly matching: readonly AskedChangeMatching[];
}

/** What a served dataset answers a change with: by default its new version, once the change is kept. */
export type ChangeAnswer = (asked: AskedChange) => ShowcaseRowVersion | "CONFLICT" | "VALIDATION_FAILED";

/**
 * The API of `datasetId` over `rows` (by default the stored ones): pages and counts of them, its stored description,
 * and changes that are kept, of one row or of every matching one. Any other dataset is a 404. `refuse`, when given,
 * answers a change in place of keeping it, and refuses every change of matching rows.
 */
export function servedDataset(
  datasetId: string,
  rows: readonly ShowcaseRow[] = storedFile(datasetId).rows,
  refuse?: ChangeAnswer,
): ServedDataset {
  let held: readonly ShowcaseRow[] = rows;
  const versions = new Map<string, number>();
  const answer: ShowcaseAnswer = (asked: AskedQuery) => (asked.datasetId === datasetId ? pageOf(held, asked.query) : null);
  const facets = ({ request }: AskedFacets): GridFacets => {
    const matched = matchRows(held, { ...request.match, sorting: [] });
    return { facets: request.fields.map((field): GridFacet => facetOf(matched, field)) };
  };
  const change: ChangeAnswer = (asked: AskedChange) => {
    if (refuse !== undefined) return refuse(asked);
    held = held.map((row): ShowcaseRow => (row["id"] === asked.rowId ? { ...row, ...asked.change.changes } : row));
    const version = (versions.get(asked.rowId) ?? 1) + 1;
    versions.set(asked.rowId, version);
    return { rowId: asked.rowId, version };
  };
  const matching: AskedChangeMatching[] = [];
  const changeMatching = (asked: AskedChangeMatching): ShowcaseRowsChanged | "VALIDATION_FAILED" => {
    if (refuse !== undefined) return "VALIDATION_FAILED";
    matching.push(asked);
    const matched = new Set(matchRows(held, { ...asked.change.match, sorting: [] }));
    held = held.map((row): ShowcaseRow => (matched.has(row) ? { ...row, ...asked.change.changes } : row));
    return { changed: matched.size };
  };
  return {
    matching,
    answer,
    answers: {
      facets,
      change,
      changeMatching,
      meta: (id: string) => (id === datasetId ? storedMeta(datasetId) : null),
      // The API groups, totals and pivots the rows it holds now, edits included.
      analytics: ({ request }) => analyticsOf(storedMeta(datasetId), held, request),
      // The API writes the rows it holds now, edits included.
      export: ({ request }) => exportOf(storedMeta(datasetId), held, request),
    },
    rows: (): readonly ShowcaseRow[] => held,
  };
}
