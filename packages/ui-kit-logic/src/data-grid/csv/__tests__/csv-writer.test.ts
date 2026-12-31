import { describe, expect, it } from "vite-plus/test";

import { csvCellText, guardCsvFormula, isFormulaRisk, isPlainNumberText, writeCsv } from "../csv-writer";
import { writeOptions } from "./csv-test-options";

describe("the formula-injection guard", () => {
  it.each(["=1+1", '=HYPERLINK("http://x")', "+cmd", "-2+3", "@SUM(A1)", "\tx", "\r=1", "-", "+", "-x", "- 5", "-5x", "-0x10"])(
    "escapes %j with an apostrophe",
    (text) => {
      expect(isFormulaRisk(text)).toBe(true);
      expect(guardCsvFormula(text)).toBe(`'${text}`);
    },
  );

  it.each(["-5", "-1.5e3", "+3", "-0", "-.5", "+1E-7", "-5.", "-12345678901234567890"])(
    "leaves the plain number %j alone (the audit's bug)",
    (text) => {
      expect(isPlainNumberText(text)).toBe(true);
      expect(guardCsvFormula(text)).toBe(text);
    },
  );

  it.each(["hello", "", "a=b", " =1", "'=1", "5-3"])("leaves %j alone: it does not start with a trigger", (text) => {
    expect(guardCsvFormula(text)).toBe(text);
  });

  it("guards text only, never a typed number", () => {
    expect(csvCellText(-5, "escape")).toBe("-5");
    expect(csvCellText(-1500, "escape")).toBe("-1500");
    expect(csvCellText("=1", "escape")).toBe("'=1");
    expect(csvCellText("=1", "off")).toBe("=1");
  });

  it("writes non-finite numbers as guarded text", () => {
    expect(csvCellText(Number.NEGATIVE_INFINITY, "escape")).toBe("'-Infinity");
    expect(csvCellText(Number.NaN, "escape")).toBe("NaN");
    expect(csvCellText(Number.NEGATIVE_INFINITY, "off")).toBe("-Infinity");
  });

  it("writes booleans and empty cells", () => {
    expect(csvCellText(true, "escape")).toBe("true");
    expect(csvCellText(false, "escape")).toBe("false");
    expect(csvCellText(null, "escape")).toBe("");
    expect(csvCellText(undefined, "escape")).toBe("");
  });
});

describe("writing CSV", () => {
  it("writes a header and rows with commas and CRLF, and no final line ending", () => {
    expect(
      writeCsv({
        header: ["id", "name"],
        rows: [
          [1, "Ada"],
          [2, null],
        ],
      }),
    ).toBe("id,name\r\n1,Ada\r\n2,");
  });

  it("quotes a field only where needed, doubling its quotes", () => {
    const rows = [["a,b", 'say "hi"', "line\nbreak", "cr\r", " lead", "trail ", "\uFEFFbom", "plain"]];
    expect(writeCsv({ rows })).toBe('"a,b","say ""hi""","line\nbreak","cr\r"," lead","trail ","\uFEFFbom",plain');
  });

  it("quotes every field when asked", () => {
    expect(writeCsv({ rows: [["a", 1]] }, writeOptions({ quoting: "always" }))).toBe('"a","1"');
  });

  it("guards formulas before quoting, unless the guard is off", () => {
    expect(writeCsv({ rows: [["=1,2", -5, "-5"]] })).toBe('"\'=1,2",-5,-5');
    expect(writeCsv({ rows: [["=1"]] }, writeOptions({ formulaGuard: "off" }))).toBe("=1");
    expect(writeCsv({ header: ["=h"], rows: [] })).toBe("'=h");
  });

  it("uses the chosen delimiter and line ending", () => {
    expect(writeCsv({ rows: [["a;b", "c"], ["d"]] }, writeOptions({ delimiter: ";", newline: "\n" }))).toBe('"a;b";c\nd');
    expect(writeCsv({ rows: [["a"], ["b"]] }, writeOptions({ newline: "\r" }))).toBe("a\rb");
  });

  it("escapes with a separate escape character, the escape itself included", () => {
    const options = writeOptions({ escape: "\\" });
    expect(writeCsv({ rows: [['a"b', "c\\d", "e\\"]] }, options)).toBe('"a\\"b","c\\\\d","e\\\\"');
  });

  it("adds a byte order mark and a final line ending when asked", () => {
    expect(writeCsv({ rows: [["a"]] }, writeOptions({ byteOrderMark: true, trailingNewline: true }))).toBe("\uFEFFa\r\n");
    expect(writeCsv({ rows: [] }, writeOptions({ trailingNewline: true }))).toBe("");
  });

  it("quotes a lone empty field in the last record, so it reads back as a record", () => {
    expect(writeCsv({ rows: [["a"], [""]] })).toBe('a\r\n""');
    expect(writeCsv({ rows: [[""], ["a"]] })).toBe("\r\na");
    expect(writeCsv({ rows: [["a"], [""]] }, writeOptions({ trailingNewline: true }))).toBe("a\r\n\r\n");
    expect(writeCsv({ rows: [["", ""]] })).toBe(",");
  });

  it("writes nothing for no rows", () => {
    expect(writeCsv({ rows: [] })).toBe("");
  });
});
