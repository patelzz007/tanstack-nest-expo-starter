// What the business scenarios' tests serve (#51): the rows and key figures the API stores for a scenario's dataset
// (read from its data file, not imported), behind a stand-in for the API that pages, counts and changes them. The
// stand-in pages with the free examples' small query reader; a change it is sent is kept, so the table shows it when
// it reads again, as it would from the API. The API's own tests check its semantics in full.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
  type GridFacet,
  type GridFacets,
  type GridFacetValue,
  GridFilterGroupSchema,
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

// The app's own tests start in its folder, the root's coverage run in the repository's.
const DATA_PATH = ["api", "src", "contexts", "showcase-datasets", "data"];
const FROM_APP = join(process.cwd(), "..", ...DATA_PATH);
const DATA_FOLDER = existsSync(FROM_APP) ? FROM_APP : join(process.cwd(), "apps", ...DATA_PATH);

/** A stored dataset file, as far as the tests read it. */
const StoredFileSchema = z.object({
  id: z.string(),
  scenario: ShowcaseScenarioSchema,
  rowId: z.string(),
  generated: z.boolean(),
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

/** What the API reads of a stored key figure: its value, and what it sums up, of which rows, times what. */
const KeyFigureSchema = z.object({
  value: z.record(z.string(), z.json()),
  source: z
    .object({
      columnId: z.string(),
      aggregation: z.enum(["sum", "count", "average", "min", "max"]),
      where: GridFilterGroupSchema.optional(),
      factor: z.number().optional(),
    })
    .optional(),
});

/** The numbers of `field` among `rows`. */
function numbersOf(rows: readonly ShowcaseRow[], field: string): number[] {
  return rows.flatMap((row: ShowcaseRow): number[] => {
    const parsed = z.number().safeParse(row[field]);
    return parsed.success ? [parsed.data] : [];
  });
}

/** A key figure of `rows`, as the API works it out: a count of the rows with a value, or of the numbers a sum, a mean or a bound. */
function keyFigureOf(rows: readonly ShowcaseRow[], field: string, aggregation: string): number | null {
  if (aggregation === "count") return rows.filter((row): boolean => row[field] !== null && row[field] !== undefined).length;
  const numbers = numbersOf(rows, field);
  const sum = numbers.reduce((total: number, value: number): number => total + value, 0);
  if (aggregation === "sum") return sum;
  if (numbers.length === 0) return null;
  if (aggregation === "average") return sum / numbers.length;
  return aggregation === "min" ? Math.min(...numbers) : Math.max(...numbers);
}

/**
 * The description of `datasetId` with its key figures worked out from `rows`, the rows held now, as the API works them
 * out on every read (#51): each one that sums up a column, of the rows its `where` keeps, times its factor. A
 * generated dataset's rows are a test's few, not the API's, so its figures stay as stored.
 */
export function metaOver(datasetId: string, rows: readonly ShowcaseRow[]): ShowcaseDatasetMeta {
  const meta = storedMeta(datasetId);
  if (storedFile(datasetId).generated) return meta;
  const kpis = meta.kpis.map((kpi): z.core.util.JSONType => {
    const { value, source } = KeyFigureSchema.parse(kpi);
    if (source === undefined) return kpi;
    const kept = source.where === undefined ? rows : matchRows(rows, { filter: source.where, search: "", sorting: [] });
    const figure = keyFigureOf(kept, source.columnId, source.aggregation);
    const current = figure === null ? null : figure * (source.factor ?? 1);
    return { ...z.record(z.string(), z.json()).parse(kpi), value: { ...value, current } };
  });
  return { ...meta, kpis };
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
  /** Takes a row away, as someone else's removal would, so a count confirmed before is out of date. */
  readonly drop: (rowId: string) => void;
}

/** What a served dataset answers a change with: by default its new version, once the change is kept. */
export type ChangeAnswer = (asked: AskedChange) => ShowcaseRowVersion | "CONFLICT" | "VALIDATION_FAILED";

/**
 * The API of `datasetId` over `rows` (by default the stored ones): pages and counts of them, its stored description,
 * and changes that are kept, of one row or of every matching one. Any other dataset is a 404. `refuse`, when given,
 * answers a change in place of keeping it, and refuses every change of matching rows. A change of matching rows whose
 * confirmed rows are another number now is a conflict, as the API's is.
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
  const changeMatching = (asked: AskedChangeMatching): ShowcaseRowsChanged | "VALIDATION_FAILED" | "CONFLICT" => {
    if (refuse !== undefined) return "VALIDATION_FAILED";
    matching.push(asked);
    // The API changes nothing when the rows the person confirmed are another number now.
    const { confirmed } = asked.change;
    if (confirmed !== undefined && matchRows(held, { ...confirmed.match, sorting: [] }).length !== confirmed.count)
      return "CONFLICT";
    const matched = new Set(matchRows(held, { ...asked.change.match, sorting: [] }));
    held = held.map((row): ShowcaseRow => (matched.has(row) ? { ...row, ...asked.change.changes } : row));
    return { changed: matched.size };
  };
  return {
    matching,
    drop: (rowId: string): void => {
      held = held.filter((row): boolean => row["id"] !== rowId);
    },
    answer,
    answers: {
      facets,
      change,
      changeMatching,
      // The API works the key figures out of the rows it holds now, edits included.
      meta: (id: string) => (id === datasetId ? metaOver(datasetId, held) : null),
      // The API groups, totals and pivots the rows it holds now, edits included.
      analytics: ({ request }) => analyticsOf(storedMeta(datasetId), held, request),
      // The API writes the rows it holds now, edits included.
      export: ({ request }) => exportOf(storedMeta(datasetId), held, request),
    },
    rows: (): readonly ShowcaseRow[] => held,
  };
}
