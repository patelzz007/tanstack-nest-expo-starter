// The million generated records, read lazily (answer 34). A record is made from its index only when a page needs it,
// a page is read forwards or backwards through the indexes, and a filter is a stream over them that stops after a
// fixed number of records, so no request costs more than that number however selective the filter is.
import {
  GENERATED_RECORD_COUNT,
  type GeneratedRecord,
  type GridPage,
  type GridPagination,
  type GridQuery,
} from "@repo/contracts";
import { z } from "zod";

import { ApiException } from "../../../platform/errors/api-exception.js";
import { queryFingerprint, readCursorAt } from "../../../platform/grid/grid-cursor.js";
import type { GridOrder } from "../../../platform/grid/grid-order.js";
import { translateSorting } from "../../../platform/grid/grid-order.js";
import { translateMatch } from "../../../platform/grid/grid-predicate.js";
import { compilePredicate, orRefuse, type RowTest } from "../../../platform/grid/in-memory-grid.js";
import { encodeCursor } from "../../../platform/pagination/cursor.js";
import type { GeneratedRecordReader } from "../application/ports/generated-records.js";
import { GENERATED_RECORDS_CATALOG } from "./generated-records-catalog.js";
import { generatedRecord } from "./record-generator.js";

/** How many records one filtered request reads at most. A page that reaches it ends early, with a cursor to go on. */
export const GENERATED_SCAN_LIMIT = 100_000;

const INVALID_QUERY = "The grid query is not valid";

/** Where the next page starts: how many records the read has passed, in its direction, for the query with this fingerprint. */
const NextIndexSchema = z.strictObject({ query: z.string(), next: z.number().int().min(0).max(GENERATED_RECORD_COUNT) });

/** Refuses a query, naming the part that is wrong. */
function refuse(path: string, message: string): ApiException {
  return new ApiException("VALIDATION_FAILED", INVALID_QUERY, { [path]: [message] });
}

/** The index a step of a read reaches: from the start forwards, or from the end backwards. */
function indexAt(step: number, backwards: boolean): number {
  return backwards ? GENERATED_RECORD_COUNT - 1 - step : step;
}

/** The records from step `first`, as many as are matched before `pageSize` or the scan limit, and where to go on. */
function scan(
  test: RowTest<GeneratedRecord>,
  first: number,
  pageSize: number,
  backwards: boolean,
  limited: boolean,
): { rows: GeneratedRecord[]; next: number } {
  const rows: GeneratedRecord[] = [];
  const end = limited ? Math.min(GENERATED_RECORD_COUNT, first + GENERATED_SCAN_LIMIT) : GENERATED_RECORD_COUNT;
  let step = first;
  while (step < end && rows.length < pageSize) {
    const record = generatedRecord(indexAt(step, backwards));
    if (test(record)) rows.push(record);
    step += 1;
  }
  return { rows, next: step };
}

/** Whether the first sort key reads the records from the last index to the first. Every sortable field follows the index. */
function readsBackwards(order: GridOrder): boolean {
  return order.at(0)?.direction === "desc";
}

/** Reads the generated records for a grid, making each one from its index as it goes. */
export class GeneratedRecords implements GeneratedRecordReader {
  /** One page of the records the query asks for. The total is known only when nothing is filtered. */
  public page(query: GridQuery): GridPage<GeneratedRecord> {
    if (query.grouping.length > 0) throw refuse("body.grouping", "This grid groups the rows it shows itself");
    const predicate = orRefuse(translateMatch(query, GENERATED_RECORDS_CATALOG, "body"));
    const order = orRefuse(translateSorting(query.sorting, GENERATED_RECORDS_CATALOG, "body.sorting"));
    const test = compilePredicate(predicate, GENERATED_RECORDS_CATALOG);
    const backwards = readsBackwards(order);
    const filtered = predicate.kind !== "all";
    const total = filtered ? null : GENERATED_RECORD_COUNT;

    return this.read(query.pagination, {
      test,
      backwards,
      filtered,
      total,
      fingerprint: queryFingerprint(order, { filter: query.filter, search: query.search }),
    });
  }

  /** The page at the position the pagination names. */
  private read(
    pagination: GridPagination,
    {
      test,
      backwards,
      filtered,
      total,
      fingerprint,
    }: { test: RowTest<GeneratedRecord>; backwards: boolean; filtered: boolean; total: number | null; fingerprint: string },
  ): GridPage<GeneratedRecord> {
    if (pagination.kind === "offset") {
      if (filtered) throw refuse("body.pagination", "Page through filtered records with a cursor");
      const first = Math.min(pagination.pageIndex * pagination.pageSize, GENERATED_RECORD_COUNT);
      return { rows: scan(test, first, pagination.pageSize, backwards, false).rows, total, nextCursor: null };
    }

    const first =
      pagination.cursor === null
        ? 0
        : readCursorAt(NextIndexSchema, pagination.cursor, fingerprint, "body.pagination.cursor").next;
    const { rows, next } = scan(test, first, pagination.pageSize, backwards, filtered);
    const nextCursor = next < GENERATED_RECORD_COUNT ? encodeCursor({ query: fingerprint, next }) : null;

    return { rows, total, nextCursor };
  }
}
