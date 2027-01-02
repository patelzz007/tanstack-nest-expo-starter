// Spec §13.5 "No unbounded clipboard payloads" and §10's bounded sizes: whatever arrives, the CSV parser stops at its
// byte and row limits and holds nothing more, and a clipboard paste never yields more cells than its limit.

import { describe, expect, it } from "vite-plus/test";

import { createCsvParser, parseCsv, type CsvRow } from "../csv-parser";
import {
  createTsvClipboardLimits,
  parseTsvClipboard,
  type TsvClipboardLimits,
  type TsvClipboardLimitsInput,
} from "../tsv-clipboard";
import { parseOptions } from "./csv-test-options";

const KIB = 1024;
const MIB = 1024 * KIB;
/** 64 KiB of CSV records, each `abcdefgh,12345678\n` (18 bytes). */
const CHUNK = "abcdefgh,12345678\n".repeat(Math.floor((64 * KIB) / 18));

/** Clipboard limits for a test; an invalid input fails the test. */
function clipboardLimits(input: TsvClipboardLimitsInput): TsvClipboardLimits {
  const result = createTsvClipboardLimits(input);
  if (!result.success) throw result.error;
  return result.limits;
}

describe("the CSV parser under an unbounded stream (spec §13.5)", () => {
  it("stops at the byte limit, delivers no more rows, and its byte count stops growing", () => {
    const parser = createCsvParser(parseOptions({ maxBytes: MIB }));
    const delivered: CsvRow[] = [];
    // 2,000 chunks of 64 KiB is 125 MiB: far past the limit, and far more than a test should hold.
    for (let chunk = 0; chunk < 2000; chunk += 1) delivered.push(...parser.push(CHUNK));
    const bytesAtStop = parser.progress().byteCount;
    delivered.push(...parser.push(CHUNK));
    const end = parser.end();

    expect(end.stop).toEqual({ kind: "byte-limit", limit: MIB });
    expect(parser.progress().byteCount).toBe(bytesAtStop);
    expect(bytesAtStop).toBeLessThanOrEqual(MIB);
    expect(delivered.length + end.rows.length).toBeLessThanOrEqual(Math.ceil(MIB / 18));
  });

  it("stops at the row limit with exactly that many rows", () => {
    const parser = createCsvParser(parseOptions({ maxRows: 1000 }));
    const delivered: CsvRow[] = [];
    for (let chunk = 0; chunk < 100; chunk += 1) delivered.push(...parser.push(CHUNK));
    const end = parser.end();

    expect(end.stop).toEqual({ kind: "row-limit", limit: 1000 });
    expect(delivered.length + end.rows.length).toBe(1000);
  });

  it("does not buffer an unterminated quoted field past the byte limit", () => {
    const result = parseCsv(`"${"x".repeat(3 * MIB)}`, parseOptions({ maxBytes: MIB }));

    expect(result.stop).toEqual({ kind: "byte-limit", limit: MIB });
    expect(result.rows.reduce((total: number, row: CsvRow): number => total + row.fields.join("").length, 0)).toBeLessThanOrEqual(
      MIB,
    );
  });
});

describe("a clipboard paste (spec §13.5)", () => {
  it("yields no more cells than its limit, and says it stopped there", () => {
    const row = Array.from({ length: 100 }, (_cell, index: number): string => String(index)).join("\t");
    const text = `${row}\n`.repeat(5000);
    const grid = parseTsvClipboard(text, clipboardLimits({ maxCells: 10_000 }));

    expect(grid.rowCount * grid.columnCount).toBeLessThanOrEqual(10_000);
    expect(grid.rowCount).toBe(100);
    expect(grid.stop).toEqual({ kind: "cell-limit", limit: 10_000 });
  });

  it("stops reading a paste at its byte limit", () => {
    const grid = parseTsvClipboard("a\tb\n".repeat(MIB), clipboardLimits({ maxBytes: 64 * KIB }));

    expect(grid.stop).toEqual({ kind: "byte-limit", limit: 64 * KIB });
    expect(grid.rowCount).toBeLessThanOrEqual((64 * KIB) / 4);
  });
});
