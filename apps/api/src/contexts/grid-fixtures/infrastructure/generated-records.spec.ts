import {
  GENERATED_RECORD_COUNT,
  type GeneratedRecord,
  GeneratedRecordSchema,
  type GridFilterGroup,
  type GridPage,
  type GridQuery,
} from "@repo/contracts";

import { ApiException } from "../../../platform/errors/api-exception.js";
import { GENERATED_RECORDS_CATALOG } from "./generated-records-catalog.js";
import { GENERATED_SCAN_LIMIT, GeneratedRecords } from "./generated-records.js";
import { choose, FIRST_RECORD_AT, generatedRecord } from "./record-generator.js";

const records = new GeneratedRecords();

/** A query for the first page of 50 records, with some parts changed. */
const query = (parts: Partial<GridQuery> = {}): GridQuery => ({
  sorting: [],
  filter: null,
  search: "",
  pagination: { kind: "cursor", cursor: null, pageSize: 50 },
  grouping: [],
  ...parts,
});

/** A filter of one condition: the field equals the value. */
const where = (field: string, value: string | number | boolean): GridFilterGroup => ({
  kind: "group",
  combinator: "and",
  children: [{ kind: "condition", field, operator: "eq", value }],
});

/** The indexes of a page's records. */
const indexes = (page: GridPage<GeneratedRecord>): number[] => page.rows.map(({ index }) => index);

/** The page after this one, for the same query. */
const next = (page: GridPage<GeneratedRecord>, asked: GridQuery): GridPage<GeneratedRecord> =>
  records.page({ ...asked, pagination: { kind: "cursor", cursor: page.nextCursor, pageSize: 50 } });

/** The field errors of what a call throws. */
function fieldErrorsOf(call: () => void): Readonly<Record<string, readonly string[]>> | undefined {
  try {
    call();
  } catch (error) {
    if (error instanceof ApiException) return error.fieldErrors;
    throw error;
  }
  return undefined;
}

describe("generatedRecord", () => {
  it("is a pure function of the index: the same record every time, a valid one, at a minute per index", () => {
    for (const index of [0, 1, 7, 499_999, GENERATED_RECORD_COUNT - 1]) {
      const record = generatedRecord(index);
      expect(generatedRecord(index)).toEqual(record);
      expect(GeneratedRecordSchema.parse(record)).toEqual(record);
      expect(record.createdAt).toBe(FIRST_RECORD_AT + index * 60_000);
    }
    expect(generatedRecord(0).id).toBe("GR-0000001");
    expect(generatedRecord(GENERATED_RECORD_COUNT - 1).id).toBe("GR-1000000");
  });

  it("gives the same records on every machine and run", () => {
    expect(generatedRecord(0)).toEqual({
      id: "GR-0000001",
      index: 0,
      name: "Dunpa Kaloel",
      region: "EMEA",
      status: "PAUSED",
      amount: 353_183,
      quantity: 495,
      score: 99.98,
      active: false,
      createdAt: Date.UTC(2026, 0, 1),
    });
    expect(generatedRecord(2).name).toBe("Kaka Tedel");
  });

  it("spreads its values, with some scores missing and some records inactive", () => {
    const sample = Array.from({ length: 2000 }, (_: undefined, index: number): GeneratedRecord => generatedRecord(index * 499));

    expect(new Set(sample.map(({ region }) => region)).size).toBe(4);
    expect(new Set(sample.map(({ status }) => status)).size).toBe(3);
    expect(new Set(sample.map(({ name }) => name)).size).toBeGreaterThan(1500);
    expect(sample.filter(({ score }) => score === null).length).toBeGreaterThan(50);
    expect(sample.filter(({ active }) => !active).length).toBeGreaterThan(500);
  });
});

describe("choose", () => {
  it("takes the item the number points at, round the list, and the fallback from an empty list", () => {
    expect(choose(["a", "b", "c"], 4, "z")).toBe("b");
    expect(choose([], 4, "z")).toBe("z");
  });
});

describe("GENERATED_RECORDS_CATALOG", () => {
  it("reads every field of a record under its own name", () => {
    const record = generatedRecord(41);
    const read = Object.fromEntries([...GENERATED_RECORDS_CATALOG.fields.values()].map((spec) => [spec.name, spec.read(record)]));

    expect(read).toEqual(record);
  });
});

describe("GeneratedRecords", () => {
  it("counts a million records and pages through them from cursor to cursor, the same pages every time", () => {
    const first = records.page(query());
    const second = next(first, query());

    expect(first.total).toBe(GENERATED_RECORD_COUNT);
    expect(indexes(first)).toEqual(Array.from({ length: 50 }, (_: undefined, at: number): number => at));
    expect(indexes(second).at(0)).toBe(50);
    expect(records.page(query())).toEqual(first);
  });

  it("reads backwards when the first sort is descending, on any field that follows the index", () => {
    for (const field of ["id", "index", "createdAt"]) {
      const asked = query({ sorting: [{ field, direction: "desc", nulls: "last" }] });
      const first = records.page(asked);
      expect(indexes(first).slice(0, 2)).toEqual([999_999, 999_998]);
      expect(indexes(next(first, asked)).at(0)).toBe(999_949);
    }
    expect(indexes(records.page(query({ sorting: [{ field: "index", direction: "asc", nulls: "last" }] }))).at(0)).toBe(0);
  });

  it("ends at the last record, with no cursor after it", () => {
    const asked = query({ pagination: { kind: "offset", pageIndex: 0, pageSize: 50 } });
    const last = records.page({ ...asked, pagination: { kind: "offset", pageIndex: 19_999, pageSize: 50 } });

    expect(indexes(last).at(-1)).toBe(999_999);
    expect(last.nextCursor).toBeNull();
    expect(records.page({ ...asked, pagination: { kind: "offset", pageIndex: 30_000, pageSize: 50 } }).rows).toEqual([]);
  });

  it("filters and searches as a stream, with no total, and every record of the page matching", () => {
    const asked = query({ filter: where("region", "EMEA"), search: "ka" });
    const page = records.page(asked);

    expect(page.total).toBeNull();
    expect(page.rows).toHaveLength(50);
    for (const record of [...page.rows, ...next(page, asked).rows]) {
      expect(record.region).toBe("EMEA");
      expect(record.name.toLowerCase()).toContain("ka");
    }
    expect(indexes(next(page, asked)).at(0)).toBeGreaterThan(indexes(page).at(-1) ?? 0);
  });

  it("stops a filter after a fixed number of records, and gives a cursor to read on from there", () => {
    const asked = query({ filter: where("name", "Nobody") });
    const page = records.page(asked);
    let cursors = 1;
    let current = page;
    while (current.nextCursor !== null) {
      current = next(current, asked);
      cursors += 1;
    }

    expect(page.rows).toEqual([]);
    expect(page.nextCursor).not.toBeNull();
    expect(cursors).toBe(GENERATED_RECORD_COUNT / GENERATED_SCAN_LIMIT);
  });

  it("refuses what it cannot do lazily: a sort on a field that does not follow the index, offsets with a filter, grouping", () => {
    expect(fieldErrorsOf(() => records.page(query({ sorting: [{ field: "amount", direction: "asc", nulls: "last" }] })))).toEqual(
      {
        "body.sorting.0.field": ["No column amount can be sorted"],
      },
    );
    expect(
      fieldErrorsOf(() =>
        records.page(query({ filter: where("active", true), pagination: { kind: "offset", pageIndex: 0, pageSize: 5 } })),
      ),
    ).toEqual({ "body.pagination": ["Page through filtered records with a cursor"] });
    expect(fieldErrorsOf(() => records.page(query({ grouping: ["region"] })))).toEqual({
      "body.grouping": ["This grid groups the rows it shows itself"],
    });
    expect(fieldErrorsOf(() => records.page(query({ filter: where("owner", "x") })))).toEqual({
      "body.filter.children.0.field": ["No column owner can be filtered"],
    });
  });

  it("refuses a cursor of another query, or one it did not make", () => {
    const first = records.page(query());
    const other = query({ sorting: [{ field: "index", direction: "desc", nulls: "last" }] });

    for (const cursor of [first.nextCursor ?? "", "bm90IG91cnM"]) {
      expect(fieldErrorsOf(() => records.page({ ...other, pagination: { kind: "cursor", cursor, pageSize: 5 } }))).toEqual({
        "body.pagination.cursor": ["Start again from the first page"],
      });
    }
  });

  it("serves a page from deep in the million, sorted or filtered, in well under a second", () => {
    const deep = records.page(query({ pagination: { kind: "offset", pageIndex: 999, pageSize: 1000 } }));
    const started = performance.now();
    records.page(query({ pagination: { kind: "offset", pageIndex: 987, pageSize: 1000 } }));
    records.page(
      query({
        sorting: [{ field: "createdAt", direction: "desc", nulls: "last" }],
        pagination: { kind: "cursor", cursor: null, pageSize: 1000 },
      }),
    );
    records.page(query({ filter: where("name", "Nobody"), pagination: { kind: "cursor", cursor: null, pageSize: 1000 } }));
    const elapsed = performance.now() - started;

    expect(indexes(deep).at(-1)).toBe(999_999);
    // The name's budget, a second: alone this takes about a tenth of it, but under `ci:local`'s parallel load it took
    // 808 ms once, so a half-second bound failed a correct run.
    expect(elapsed).toBeLessThan(1000);
  });
});
