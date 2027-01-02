import { describe, expect, it } from "vite-plus/test";

import {
  DEFAULT_IMPORT_LIMITS,
  DEFAULT_IMPORT_MAX_BYTES,
  DEFAULT_IMPORT_MAX_ROWS,
  fallbackHeader,
  ImportLimitsSchema,
  limitBreach,
  ParsedTableSchema,
  uniqueHeaders,
} from "../parsed-table";
import { parsedTable } from "./import-fixtures";

describe("import limits", () => {
  it("default to 100 MB and 500,000 rows (answer 49), and are configurable", () => {
    expect(DEFAULT_IMPORT_MAX_BYTES).toBe(104_857_600);
    expect(DEFAULT_IMPORT_LIMITS).toEqual({
      maxBytes: DEFAULT_IMPORT_MAX_BYTES,
      maxRows: DEFAULT_IMPORT_MAX_ROWS,
      maxColumns: 1000,
    });
    expect(ImportLimitsSchema.parse({ maxRows: 10 }).maxRows).toBe(10);
    expect(ImportLimitsSchema.safeParse({ maxRows: 0 }).success).toBe(false);
  });

  it("are broken by too many rows or columns, never truncated", () => {
    const table = parsedTable(
      ["a", "b"],
      [
        ["1", "2"],
        ["3", "4"],
      ],
    );
    expect(limitBreach(table, DEFAULT_IMPORT_LIMITS)).toBeNull();
    expect(limitBreach(table, { ...DEFAULT_IMPORT_LIMITS, maxRows: 1 })?.code).toBe("too-many-rows");
    expect(limitBreach(table, { ...DEFAULT_IMPORT_LIMITS, maxColumns: 1 })?.code).toBe("too-many-columns");
  });
});

describe("headers", () => {
  it("fall back to a column number and are made unique without case", () => {
    expect(fallbackHeader(2)).toBe("Column 3");
    expect(uniqueHeaders(["Name", "name", "Name", "Age"])).toEqual({
      headers: ["Name", "name (2)", "Name (3)", "Age"],
      renamed: true,
    });
    expect(uniqueHeaders(["a", "b"]).renamed).toBe(false);
  });
});

describe("ParsedTableSchema", () => {
  it("accepts a parsed table and refuses a forged one", () => {
    expect(ParsedTableSchema.safeParse(parsedTable(["a"], [["x"]])).success).toBe(true);
    expect(
      ParsedTableSchema.safeParse({ headers: ["a"], keys: ["a"], columnTypes: [null], rows: [{ sourceRow: 0, cells: [] }] })
        .success,
    ).toBe(false);
  });
});
