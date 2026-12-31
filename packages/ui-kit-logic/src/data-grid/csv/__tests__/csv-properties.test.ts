// Properties the CSV engine must hold for any input (spec §11.4): what the writer writes, the parser reads back;
// chunk boundaries never change a parse; the formula guard never changes a plain number; no header reaches a
// prototype; and no input makes the parser throw.

import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";

import { guardFormulaText } from "../../security/formula-guard";
import type { CsvParseOptionsInput } from "../csv-options";
import { createCsvParser, parseCsv, type CsvParseResult, type CsvRow } from "../csv-parser";
import { writeCsv } from "../csv-writer";
import { parseTsvClipboard, writeTsvClipboard } from "../tsv-clipboard";
import { parseOptions, writeOptions } from "./csv-test-options";

/** Characters that stress quoting: every delimiter, both quotes, both line breaks, spaces, a BOM, a surrogate pair. */
const TRICKY = fc.constantFrom("a", "b", ",", ";", "\t", "|", '"', "'", "\\", "\r", "\n", " ", "=", "-", "\uFEFF", "é", "😀");

/** A field: tricky characters, or any text at all. */
const FIELD = fc.oneof(fc.string({ unit: TRICKY, maxLength: 8 }), fc.string({ maxLength: 8 }));

/** A grid of strings with at least one field per row: a record with no fields cannot be written. */
const GRID = fc.array(fc.array(FIELD, { minLength: 1, maxLength: 5 }), { maxLength: 6 });

/** A delimiter the writer and parser may share with the default quote. */
const DELIMITER = fc.constantFrom(",", ";", "\t", "|", " ", "\u001E");

/** A line ending the writer may write. */
const NEWLINE = fc.constantFrom<"\n" | "\r\n" | "\r">("\n", "\r\n", "\r");

/** The raw fields of every row. */
function fieldsOf(rows: readonly CsvRow[]): (readonly string[])[] {
  return rows.map((row: CsvRow): readonly string[] => row.fields);
}

/** Parses a text pushed in the given pieces. */
function parsePieces(pieces: readonly string[], input: CsvParseOptionsInput): CsvParseResult {
  const parser = createCsvParser(parseOptions(input));
  const rows: CsvRow[] = [];
  for (const piece of pieces) rows.push(...parser.push(piece));
  const ended = parser.end();
  return { ...ended, rows: [...rows, ...ended.rows] };
}

/** The text cut at the given offsets, in order. */
function splitAt(text: string, offsets: readonly number[]): string[] {
  const cuts = [...new Set(offsets.map((offset: number): number => offset % (text.length + 1)))].toSorted((a, b) => a - b);
  const pieces: string[] = [];
  let start = 0;
  for (const cut of cuts) {
    pieces.push(text.slice(start, cut));
    start = cut;
  }
  pieces.push(text.slice(start));
  return pieces;
}

describe("CSV properties", () => {
  it("reads back what it writes, for any grid, delimiter, line ending and quoting", () => {
    fc.assert(
      fc.property(GRID, DELIMITER, NEWLINE, fc.boolean(), fc.boolean(), (grid, delimiter, newline, always, trailing) => {
        const options = writeOptions({
          delimiter,
          newline,
          quoting: always ? "always" : "as-needed",
          formulaGuard: "off",
          trailingNewline: trailing,
        });
        const text = writeCsv({ rows: grid }, options);
        const parsed = parseCsv(text, parseOptions({ delimiter, newline }));
        expect(fieldsOf(parsed.rows)).toEqual(grid);
        expect(parsed.stop).toEqual({ kind: "complete" });
      }),
    );
  });

  it("reads back what it writes with a separate escape character and a byte order mark", () => {
    fc.assert(
      fc.property(GRID, DELIMITER, (grid, delimiter) => {
        const options = writeOptions({ delimiter, escape: "\\", formulaGuard: "off", byteOrderMark: true });
        const parsed = parseCsv(writeCsv({ rows: grid }, options), parseOptions({ delimiter, newline: "\r\n", escape: "\\" }));
        expect(fieldsOf(parsed.rows)).toEqual(grid);
      }),
    );
  });

  it("reads back guarded cells as the guard wrote them", () => {
    fc.assert(
      fc.property(GRID, (grid) => {
        const parsed = parseCsv(writeCsv({ rows: grid }), parseOptions({ delimiter: ",", newline: "\r\n" }));
        expect(fieldsOf(parsed.rows)).toEqual(grid.map((row) => row.map(guardFormulaText)));
      }),
    );
  });

  it("gives the same result however the input is chunked", () => {
    fc.assert(
      fc.property(
        fc.oneof(
          GRID.map((grid) => writeCsv({ rows: grid })),
          fc.string({ unit: TRICKY, maxLength: 60 }),
        ),
        fc.array(fc.nat(), { maxLength: 8 }),
        fc.constantFrom<CsvParseOptionsInput>(
          {},
          { header: true },
          { comment: "#", skipEmpty: "whitespace" },
          { detectionRows: 1 },
        ),
        (text, offsets, input) => {
          expect(parsePieces(splitAt(text, offsets), input)).toEqual(parseCsv(text, parseOptions(input)));
        },
      ),
    );
  });

  it("never changes a plain number when guarding", () => {
    fc.assert(
      fc.property(fc.oneof(fc.double({ noNaN: true, noDefaultInfinity: true }), fc.integer()), (value) => {
        expect(guardFormulaText(String(value))).toBe(String(value));
      }),
    );
    fc.assert(
      fc.property(fc.stringMatching(/^[+-]?(?:\d{1,6}(?:\.\d{0,4})?|\.\d{1,4})(?:[eE][+-]?\d{1,3})?$/), (text) => {
        expect(guardFormulaText(text)).toBe(text);
      }),
    );
  });

  it("never lets a header name reach an object's prototype", () => {
    const name = fc.oneof(fc.constantFrom("__proto__", "constructor", "prototype", "toString", "a"), fc.string({ maxLength: 4 }));
    fc.assert(
      fc.property(fc.array(name, { minLength: 1, maxLength: 6 }), (header) => {
        const text = writeCsv({ header, rows: [header.map((_, index) => String(index))] }, writeOptions({ formulaGuard: "off" }));
        const row = parseCsv(text, parseOptions({ delimiter: ",", header: true })).rows.at(0);
        const record = Object.fromEntries(row?.byName ?? []);
        expect(Object.getPrototypeOf(record)).toBe(Object.prototype);
        expect(Object.keys(record)).toHaveLength(header.length);
        for (const reserved of ["__proto__", "constructor", "prototype"]) {
          expect(row?.byName.has(reserved)).toBe(false);
        }
      }),
    );
  });

  it("never throws, and keeps every row within the limits", () => {
    fc.assert(
      fc.property(fc.string({ unit: TRICKY, maxLength: 80 }), fc.integer({ min: 1, max: 5 }), (text, maxRows) => {
        const result = parseCsv(text, parseOptions({ maxRows }));
        expect(result.rows.length).toBeLessThanOrEqual(maxRows);
      }),
    );
  });

  it("reads back clipboard text it writes, for any rectangle", () => {
    const rectangle = fc
      .integer({ min: 1, max: 4 })
      .chain((width) => fc.array(fc.array(FIELD, { minLength: width, maxLength: width }), { maxLength: 5 }));
    fc.assert(
      fc.property(rectangle, (grid) => {
        expect(parseTsvClipboard(writeTsvClipboard(grid)).cells).toEqual(grid);
      }),
    );
  });
});
