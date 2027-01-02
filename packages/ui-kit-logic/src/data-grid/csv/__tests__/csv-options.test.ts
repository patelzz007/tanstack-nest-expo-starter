import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

import {
  CSV_DEFAULT_MAX_BYTES,
  CSV_DEFAULT_MAX_ROWS,
  CSV_DELIMITER_CANDIDATES,
  CsvCellSchema,
  CsvOptionsError,
  CsvParseOptionsSchema,
  createCsvParseOptions,
  createCsvWriteOptions,
  DEFAULT_CSV_PARSE_OPTIONS,
  DEFAULT_CSV_WRITE_OPTIONS,
} from "../csv-options";

/** Candidates that include the quote. */
const QUOTE_CANDIDATES: [string, ...string[]] = [",", '"'];

/** One candidate more than the limit. */
const SEVENTEEN_CANDIDATES: [string, ...string[]] = [
  "a",
  "b",
  "c",
  "d",
  "e",
  "f",
  "g",
  "h",
  "i",
  "j",
  "k",
  "l",
  "m",
  "n",
  "o",
  "p",
  "q",
];

/** The paths of the fields an input was refused for. */
function refusedPaths(result: ReturnType<typeof createCsvParseOptions> | ReturnType<typeof createCsvWriteOptions>): string[] {
  if (result.success) return [];
  const cause = result.error.cause;
  return cause instanceof z.ZodError ? cause.issues.map((issue): string => issue.path.map(String).join(".")) : [];
}

describe("CSV parse options", () => {
  it("default to detection, no header, no typing, 100 MB and 500,000 rows", () => {
    expect(DEFAULT_CSV_PARSE_OPTIONS).toMatchObject({
      delimiter: "auto",
      newline: "auto",
      quote: '"',
      escape: '"',
      header: false,
      skipEmpty: "none",
      detectionRows: 10,
      maxBytes: 100 * 1024 * 1024,
      maxRows: 500_000,
    });
    expect(CSV_DEFAULT_MAX_BYTES).toBe(104_857_600);
    expect(CSV_DEFAULT_MAX_ROWS).toBe(500_000);
    expect(DEFAULT_CSV_PARSE_OPTIONS.delimiterCandidates).toEqual([...CSV_DELIMITER_CANDIDATES]);
    expect(DEFAULT_CSV_PARSE_OPTIONS.transform).toBeUndefined();
  });

  it("default the escape to the quote, and keep an explicit one", () => {
    const single = createCsvParseOptions({ quote: "'" });
    const backslash = createCsvParseOptions({ escape: "\\" });
    expect(single.success && single.options.escape).toBe("'");
    expect(backslash.success && backslash.options.escape).toBe("\\");
  });

  it("keep the transform and header hooks", () => {
    const transform = (field: string): string => field.toUpperCase();
    const mapHeader = (name: string): string => name.trim();
    const result = createCsvParseOptions({ transform, mapHeader });
    expect(result.success && result.options.transform).toBe(transform);
    expect(result.success && result.options.mapHeader).toBe(mapHeader);
  });

  it.each([
    ["a delimiter that is the quote", { delimiter: '"' }, "delimiter"],
    ["a delimiter that is the escape", { delimiter: "\\", escape: "\\" }, "delimiter"],
    ["a candidate that is the quote", { delimiterCandidates: QUOTE_CANDIDATES }, "delimiter"],
    ["too many candidates", { delimiterCandidates: SEVENTEEN_CANDIDATES }, "delimiterCandidates"],
    ["a line break as delimiter", { delimiter: "\n" }, "delimiter"],
    ["a CR as delimiter", { delimiter: "\r" }, "delimiter"],
    ["the byte order mark as delimiter", { delimiter: "\uFEFF" }, "delimiter"],
    ["a two-character delimiter", { delimiter: "::" }, "delimiter"],
    ["a line break as quote", { quote: "\n" }, "quote"],
    ["a CR as quote", { quote: "\r" }, "quote"],
    ["a comment with a line break", { comment: "#\n" }, "comment"],
    ["a comment with a CR", { comment: "#\r" }, "comment"],
    ["a comment that starts with a delimiter", { delimiter: ";", comment: ";x" }, "comment"],
    ["a comment that starts with a candidate", { comment: "|" }, "comment"],
    ["a comment that starts with the quote", { comment: '"' }, "comment"],
    ["an empty comment", { comment: "" }, "comment"],
    ["a zero row limit", { maxRows: 0 }, "maxRows"],
    ["a fractional byte limit", { maxBytes: 1.5 }, "maxBytes"],
    ["a zero preview", { preview: 0 }, "preview"],
    ["too many detection rows", { detectionRows: 1001 }, "detectionRows"],
  ])("refuse %s, as an error value", (_label, input, path) => {
    const result = createCsvParseOptions(input);
    expect(result.success).toBe(false);
    expect(!result.success && result.error).toBeInstanceOf(CsvOptionsError);
    expect(!result.success && result.error.message).toBe("Invalid CSV options");
    expect(refusedPaths(result).some((refused: string): boolean => refused.startsWith(path))).toBe(true);
  });

  it("refuse an empty list of delimiter candidates", () => {
    expect(CsvParseOptionsSchema.safeParse({ delimiterCandidates: [] }).success).toBe(false);
  });

  it("refuse a transform that is not a function", () => {
    expect(createCsvParseOptions({ transform: JSON.parse('"not a function"') }).success).toBe(false);
  });

  it("accept a comment that does not start with a delimiter", () => {
    expect(createCsvParseOptions({ comment: "#" }).success).toBe(true);
    expect(createCsvParseOptions({}).success).toBe(true);
    expect(createCsvParseOptions().success).toBe(true);
  });
});

describe("CSV write options", () => {
  it("default to commas, CRLF, quotes as needed, the guard on and no byte order mark", () => {
    expect(DEFAULT_CSV_WRITE_OPTIONS).toMatchObject({
      delimiter: ",",
      newline: "\r\n",
      quote: '"',
      escape: '"',
      quoting: "as-needed",
      formulaGuard: "escape",
      byteOrderMark: false,
      trailingNewline: false,
    });
    expect(createCsvWriteOptions().success).toBe(true);
  });

  it("default the escape to the quote", () => {
    const result = createCsvWriteOptions({ quote: "'" });
    expect(result.success && result.options.escape).toBe("'");
  });

  it.each([
    ["a delimiter that is the quote", { delimiter: '"' }],
    ["a delimiter that is the escape", { delimiter: "\\", escape: "\\" }],
    ["a line break as delimiter", { delimiter: "\n" }],
  ])("refuse %s", (_label, input) => {
    const result = createCsvWriteOptions(input);
    expect(result.success).toBe(false);
    expect(refusedPaths(result)).toContain("delimiter");
  });
});

describe("CSV cells", () => {
  it("are text, numbers, booleans or null", () => {
    expect(["a", 1, true, null].every((cell) => CsvCellSchema.safeParse(cell).success)).toBe(true);
    expect(CsvCellSchema.safeParse([]).success).toBe(false);
  });
});
