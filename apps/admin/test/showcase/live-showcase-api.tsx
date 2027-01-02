// A stand-in for the showcase datasets API that keeps what it is sent (#51): each dataset starts as the API stores it
// (apps/api/src/contexts/showcase-datasets/data) and every change, added row, removal, copy, restore, move and change of
// all matching rows is applied to it, as the API applies it in memory, so an example's test sees the rows its writes
// leave. Reads answer as `examplesApi` does, over the rows as they are now; the matching rows of a bulk change are found
// by the API's own executor (@repo/grid-engine). A test may replace any answer, to refuse a write say.

import type { GridPage, ShowcaseJobsAdvanced, ShowcaseRow, ShowcaseRowVersion } from "@repo/contracts";
import { recordCatalog, selectRows } from "@repo/grid-engine";
import { z } from "zod";

import {
  type AskedAdd,
  type AskedChange,
  type AskedChangeMatching,
  type AskedMove,
  type AskedQuery,
  type AskedRemove,
  fakeShowcaseApi,
  type ShowcaseAnswers,
  type ShowcaseApiFake,
} from "./fake-showcase-api";
import { previewOf } from "./import-preview-fake";
import { analyticsOf, exportOf, treePageOf } from "./stored-analytics";
import { facetsOf, pageOf, searchedFields, storedDataset, type StoredDataset } from "./stored-showcase-data";

/** The fake, and the rows of each dataset as the writes left them. */
export interface LiveShowcaseApi extends ShowcaseApiFake {
  readonly rows: (datasetId: string) => readonly ShowcaseRow[];
}

/** A value a row holds. */
type Cell = z.core.util.JSONType;

/** An id that ends in digits, such as `s-20` or `INV-0080`. */
const NUMBERED_ID = /^(?<prefix>.*?)(?<digits>\d+)$/u;

/** One dataset as the writes left it: its rows, each row's version, and the rows removed, to put back. */
class LiveDataset {
  public readonly rows: ShowcaseRow[];
  private readonly versions = new Map<string, number>();
  private readonly removed = new Map<string, { readonly row: ShowcaseRow; readonly position: number }>();
  private readonly issued: Set<string>;

  public constructor(public readonly stored: StoredDataset) {
    this.rows = [...stored.rows];
    this.issued = new Set(this.rows.map((row: ShowcaseRow): string => this.idOf(row)));
  }

  /** A row's id. */
  public idOf(row: ShowcaseRow): string {
    return String(row[this.stored.meta.rowId]);
  }

  /** The row with `rowId`, and where it stands, or `undefined`. */
  public find(rowId: string): { readonly row: ShowcaseRow; readonly position: number } | undefined {
    const position = this.rows.findIndex((row: ShowcaseRow): boolean => this.idOf(row) === rowId);
    const row = this.rows.at(position);
    return position < 0 || row === undefined ? undefined : { row, position };
  }

  /** A row's version: 1 until it first changes. */
  public versionOf(rowId: string): number {
    return this.versions.get(rowId) ?? 1;
  }

  /** Puts `row` at `position` in place of the row there, at its next version, and answers that version. */
  public replace(position: number, row: ShowcaseRow): ShowcaseRowVersion {
    const rowId = this.idOf(row);
    const version = this.versionOf(rowId) + 1;
    this.rows.splice(position, 1, row);
    this.versions.set(rowId, version);
    return { rowId, version };
  }

  /**
   * Adds `row` under a new id, made as the API makes one, and answers the id at version 1: at the end, or right after
   * the row `afterRowId` (first for `null`), as the API places a row among its stored rows.
   */
  public append(row: ShowcaseRow, afterRowId: string | null | undefined = undefined): ShowcaseRowVersion {
    const rowId = this.nextId();
    const { rowId: idField, fields } = this.stored.meta;
    const numbered = fields.find(({ name }) => name === idField)?.kind === "number";
    this.issued.add(rowId);
    const at =
      afterRowId === undefined ? this.rows.length : afterRowId === null ? 0 : (this.find(afterRowId)?.position ?? -1) + 1;
    this.rows.splice(at, 0, { ...row, [idField]: numbered ? Number(rowId) : rowId });
    return { rowId, version: 1 };
  }

  /** Takes a row out, to put back on a restore. */
  public remove(rowId: string): void {
    const found = this.find(rowId);
    if (found === undefined) return;
    this.rows.splice(found.position, 1);
    this.removed.set(rowId, found);
  }

  /** Puts a removed row back where it stood, at its next version, or answers `null` when none was removed. */
  public restore(rowId: string): ShowcaseRowVersion | null {
    const held = this.removed.get(rowId);
    if (held === undefined) return null;
    this.removed.delete(rowId);
    this.rows.splice(Math.min(held.position, this.rows.length), 0, held.row);
    const version = this.versionOf(rowId) + 1;
    this.versions.set(rowId, version);
    return { rowId, version };
  }

  /** The next number after the largest id, as the API makes an added row's id. */
  private nextId(): string {
    const first = NUMBERED_ID.exec([...this.issued].at(0) ?? "")?.groups;
    const prefix = first?.["prefix"] ?? "added-";
    const digits = first?.["digits"] ?? "0";
    const largest = Math.max(
      0,
      ...[...this.issued].map((id: string): number => {
        const parts = NUMBERED_ID.exec(id)?.groups;
        return parts?.["prefix"] === prefix ? Number(parts["digits"]) : 0;
      }),
    );
    return `${prefix}${String(largest + 1).padStart(digits.length, "0")}`;
  }
}

/** The answers that apply each write to `datasetOf`'s dataset, as the API does. */
function writeAnswers(datasetOf: (datasetId: string) => LiveDataset): ShowcaseAnswers {
  return {
    change: ({ datasetId, rowId, change }: AskedChange) => {
      const dataset = datasetOf(datasetId);
      const found = dataset.find(rowId);
      if (found === undefined) return "VALIDATION_FAILED";
      if (change.version !== null && change.version !== dataset.versionOf(rowId)) return "CONFLICT";
      return dataset.replace(found.position, { ...found.row, ...change.changes });
    },
    add: ({ datasetId, add }: AskedAdd) => {
      const dataset = datasetOf(datasetId);
      const empty = dataset.stored.meta.fields.map(({ name, kind }): [string, Cell] => [name, kind === "multi" ? [] : null]);
      return dataset.append({ ...Object.fromEntries(empty), ...add.values }, add.afterRowId);
    },
    remove: ({ datasetId, rowId, version }: AskedRemove) => {
      const dataset = datasetOf(datasetId);
      if (version !== null && version !== dataset.versionOf(rowId)) return "CONFLICT";
      dataset.remove(rowId);
      return "removed";
    },
    changeMatching: ({ datasetId, change }: AskedChangeMatching) => {
      const dataset = datasetOf(datasetId);
      const { fields, rowId } = dataset.stored.meta;
      const catalog = recordCatalog(fields, rowId);
      const { confirmed } = change;
      if (
        confirmed !== undefined &&
        selectRows(dataset.rows, catalog, { ...confirmed.match, sorting: [] }, "body.confirmed").length !== confirmed.count
      ) {
        return "CONFLICT";
      }
      const matched = selectRows(dataset.rows, catalog, { ...change.match, sorting: [] }, "body.match");
      for (const row of matched) {
        const found = dataset.find(dataset.idOf(row));
        if (found !== undefined) dataset.replace(found.position, { ...found.row, ...change.changes });
      }
      return { changed: matched.length };
    },
    copy: ({ datasetId, rowId, changes, afterRowId }) => {
      const dataset = datasetOf(datasetId);
      const found = dataset.find(rowId);
      return found === undefined ? "NOT_FOUND" : dataset.append({ ...found.row, ...changes }, afterRowId);
    },
    restore: ({ datasetId, rowId }) => datasetOf(datasetId).restore(rowId) ?? "NOT_FOUND",
    move: (asked: AskedMove) => moveAnswer(datasetOf(asked.datasetId), asked),
    importPreview: ({ datasetId, request }) => previewOf(storedDataset(datasetId).meta, request),
    advanceJobs: ({ datasetId }) => advanceAnswer(datasetOf(datasetId)),
    retryJob: ({ datasetId, rowId }) => {
      const dataset = datasetOf(datasetId);
      const found = dataset.find(rowId);
      if (found?.row["state"] !== "failed") return "VALIDATION_FAILED";
      return dataset.replace(found.position, {
        ...found.row,
        state: "queued",
        progress: 0,
        log: [...logOf(found.row), "Retried"],
      });
    },
  };
}

/** A job's log, or none. */
function logOf(row: ShowcaseRow): Cell[] {
  const log = row["log"];
  return log === null || log === undefined || Object.getPrototypeOf(log) !== Array.prototype
    ? []
    : [...z.array(z.json()).parse(log)];
}

/** A tick of a job queue, as the API makes it: running jobs 5 points on and done at 100, else the first queued starts. */
function advanceAnswer(dataset: LiveDataset): ShowcaseJobsAdvanced {
  const running = dataset.rows.filter((row: ShowcaseRow): boolean => row["state"] === "running");
  const queued = running.length === 0 ? dataset.rows.find((row: ShowcaseRow): boolean => row["state"] === "queued") : undefined;
  const changed = running.map((row: ShowcaseRow): ShowcaseRow => {
    const progress = Math.min(100, Number(row["progress"]) + 5);
    return progress === 100 ? { ...row, progress, state: "done", log: [...logOf(row), "Finished"] } : { ...row, progress };
  });
  if (queued !== undefined) {
    changed.push({
      ...queued,
      state: "running",
      attempts: Number(queued["attempts"]) + 1,
      log: [...logOf(queued), "Started on worker-1"],
    });
  }
  const jobs = changed.map((row: ShowcaseRow): ShowcaseRowVersion => {
    const found = dataset.find(dataset.idOf(row));
    return found === undefined ? { rowId: dataset.idOf(row), version: 1 } : dataset.replace(found.position, row);
  });
  return { jobs };
}

/** A move in the manual order, as the API makes it: before a row or last, every place numbered again from 1. */
function moveAnswer(dataset: LiveDataset, { rowId, move }: AskedMove): ShowcaseRowVersion | "CONFLICT" | "VALIDATION_FAILED" {
  const { orderField } = dataset.stored;
  const { beforeRowId, version } = move;
  if (orderField === null || dataset.find(rowId) === undefined || beforeRowId === rowId) return "VALIDATION_FAILED";
  if (beforeRowId !== null && dataset.find(beforeRowId) === undefined) return "VALIDATION_FAILED";
  if (version !== null && version !== dataset.versionOf(rowId)) return "CONFLICT";
  const placeOf = (row: ShowcaseRow): number => Number(row[orderField] ?? Number.MAX_SAFE_INTEGER);
  const others = dataset.rows
    .toSorted((left: ShowcaseRow, right: ShowcaseRow): number => placeOf(left) - placeOf(right))
    .map((row: ShowcaseRow): string => dataset.idOf(row))
    .filter((id: string): boolean => id !== rowId);
  const at = beforeRowId === null ? others.length : others.indexOf(beforeRowId);
  const order = [...others.slice(0, at), rowId, ...others.slice(at)];
  for (const [index, id] of order.entries()) {
    const found = dataset.find(id);
    if (found !== undefined && found.row[orderField] !== index + 1)
      dataset.replace(found.position, { ...found.row, [orderField]: index + 1 });
  }
  return { rowId, version: dataset.versionOf(rowId) };
}

/**
 * An API over every dataset it stores that keeps the writes it is sent, made once per test: `answers` replaces any of
 * its answers (a refusal of a write, say), and `rules` may wrap the answers that keep the writes, as a domain rule of
 * the API refuses some before they are kept. What the tables asked, and the changes sent, are recorded.
 */
export function liveExamplesApi(
  answers: ShowcaseAnswers = {},
  rules: (kept: ShowcaseAnswers) => ShowcaseAnswers = (kept: ShowcaseAnswers): ShowcaseAnswers => kept,
): LiveShowcaseApi {
  const live = new Map<string, LiveDataset>();
  /** The dataset `datasetId`, as the writes left it. */
  const datasetOf = (datasetId: string): LiveDataset => {
    const held = live.get(datasetId) ?? new LiveDataset(storedDataset(datasetId));
    live.set(datasetId, held);
    return held;
  };
  /** The page a query is answered with, over the rows as they are now; of a tree, the level it asks for. */
  const answer = ({ datasetId, query }: AskedQuery): GridPage<ShowcaseRow> => {
    const { rows, stored } = datasetOf(datasetId);
    if (stored.parentField !== null) return treePageOf(stored.meta, stored.parentField, rows, query);
    return pageOf(rows, query, searchedFields(datasetId));
  };
  const fake = fakeShowcaseApi(answer, {
    meta: (datasetId: string) => ({ ...datasetOf(datasetId).stored.meta, total: datasetOf(datasetId).rows.length }),
    facets: ({ datasetId, request }) => facetsOf(datasetOf(datasetId).rows, request, searchedFields(datasetId)),
    analytics: ({ datasetId, request }) => analyticsOf(datasetOf(datasetId).stored.meta, datasetOf(datasetId).rows, request),
    export: ({ datasetId, request }) => exportOf(datasetOf(datasetId).stored.meta, datasetOf(datasetId).rows, request),
    ...rules(writeAnswers(datasetOf)),
    ...answers,
  });
  return { ...fake, rows: (datasetId: string): readonly ShowcaseRow[] => datasetOf(datasetId).rows };
}
