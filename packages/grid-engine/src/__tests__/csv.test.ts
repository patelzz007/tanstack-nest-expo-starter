import { describe, expect, it } from "vite-plus/test";

import { CSV_BOM, csvCell, csvChunks, csvLine, formulaSafeText } from "../csv.js";

describe("formulaSafeText", () => {
  it("guards text that starts like a formula, and nothing else, without quoting", () => {
    expect(formulaSafeText("=1+1")).toBe("'=1+1");
    expect(formulaSafeText("-5")).toBe("-5");
    expect(formulaSafeText("a,b")).toBe("a,b");
  });
});

describe("csvCell", () => {
  it.each([
    ["plain", "plain"],
    ["", ""],
    ["a,b", '"a,b"'],
    ['say "hi"', '"say ""hi"""'],
    ["two\nlines", '"two\nlines"'],
    [" padded", '" padded"'],
  ])("writes %j as %j", (text, cell) => {
    expect(csvCell(text)).toBe(cell);
  });

  it.each([
    ["=SUM(A1:A9)", "'=SUM(A1:A9)"],
    ["+1+1", "'+1+1"],
    ["-2+3", "'-2+3"],
    ["@cmd", "'@cmd"],
    ["\t=1", "'\t=1"],
    ["\r=1", '"\'\r=1"'],
    ["＝SUM(A1)", "'＝SUM(A1)"],
    ["＠cmd", "'＠cmd"],
    ['=HYPERLINK("x")', '"\'=HYPERLINK(""x"")"'],
  ])("puts a quote mark before what a spreadsheet would run as a formula: %j", (text, cell) => {
    expect(csvCell(text)).toBe(cell);
  });

  it.each(["-5", "+5", "-12.50", "-.5", "-1e3", "3"])("leaves the plain number %s as it is", (text) => {
    expect(csvCell(text)).toBe(text);
  });
});

describe("csvChunks", () => {
  it("writes the byte order mark and the headings, then each row, every line ended with CRLF", () => {
    const text = [
      ...csvChunks({
        header: ["Title", "Done"],
        rows: [
          ["Milk", "false"],
          ["=1", "true"],
        ],
      }),
    ].join("");

    expect(text).toBe(`${CSV_BOM}Title,Done\r\nMilk,false\r\n'=1,true\r\n`);
    expect(csvLine([])).toBe("\r\n");
  });

  it("streams a long table in chunks of 500 lines, reading the rows only as it goes", () => {
    let read = 0;
    /** Counts the rows as they are read. */
    function* rows(): Generator<string[]> {
      for (let index = 0; index < 1200; index += 1) {
        read += 1;
        yield [String(index)];
      }
    }
    const chunks = csvChunks({ header: ["n"], rows: rows() });

    expect(chunks.next().value?.split("\r\n")).toHaveLength(501);
    expect(read).toBe(499);
    const rest = [...chunks];
    expect(rest.map((chunk: string): number => chunk.split("\r\n").length - 1)).toEqual([500, 201]);
  });

  it("writes the headings alone for an empty table, and ends a table that fills the last chunk exactly", () => {
    expect([...csvChunks({ header: ["a"], rows: [] })]).toEqual([`${CSV_BOM}a\r\n`]);
    const full = [...csvChunks({ header: ["a"], rows: Array.from({ length: 499 }, (): string[] => ["x"]) })];
    expect(full).toHaveLength(1);
  });
});
