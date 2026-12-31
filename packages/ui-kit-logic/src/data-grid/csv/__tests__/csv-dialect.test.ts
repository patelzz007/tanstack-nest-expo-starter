import { describe, expect, it } from "vite-plus/test";

import {
  CSV_DETECTION_SAMPLE_CHARS,
  detectCsvDelimiter,
  detectCsvDialect,
  detectCsvNewline,
  isBlankCsvRecord,
} from "../csv-dialect";
import { CSV_DELIMITER_CANDIDATES } from "../csv-options";
import type { CsvDialect } from "../csv-scanner";
import { parseOptions } from "./csv-test-options";

/** The dialect without its delimiter, for delimiter detection. */
const BASE: Omit<CsvDialect, "delimiter"> = { newline: "\n", quote: '"', escape: '"', comment: "" };

/** The delimiter detected from a complete text with the default candidates and ten records. */
function delimiterOf(text: string, rows = 10): string | undefined {
  return detectCsvDelimiter(text, BASE, CSV_DELIMITER_CANDIDATES, rows, true)?.delimiter;
}

describe("line-ending detection", () => {
  it.each([
    ["a\nb", "\n"],
    ["a\r\nb", "\r\n"],
    ["a\rb", "\r"],
    ['"x\ny"\r\nb', "\r\n"],
    ['"a ""q"" \n"\rb', "\r"],
  ])("finds the first line ending outside quotes in %j", (text, newline) => {
    expect(detectCsvNewline(text, '"', false)).toBe(newline);
  });

  it("waits on a CR at the end of the text, unless the text is complete", () => {
    expect(detectCsvNewline("a\r", '"', false)).toBeUndefined();
    expect(detectCsvNewline("a\r", '"', true)).toBe("\r");
  });

  it("waits while there is none, then falls back to LF for a complete text or a full sample", () => {
    expect(detectCsvNewline("a,b", '"', false)).toBeUndefined();
    expect(detectCsvNewline("a,b", '"', true)).toBe("\n");
    expect(detectCsvNewline("x".repeat(CSV_DETECTION_SAMPLE_CHARS), '"', false)).toBe("\n");
  });

  it("reads only the sample", () => {
    expect(detectCsvNewline(`${"x".repeat(CSV_DETECTION_SAMPLE_CHARS)}\r\n`, '"', true)).toBe("\n");
  });
});

describe("delimiter detection", () => {
  it.each([
    ["a,b,c\n1,2,3", ","],
    ["a;b;c\n1;2;3", ";"],
    ["a\tb\n1\t2", "\t"],
    ["a|b\n1|2", "|"],
    ["a\u001Eb\n1\u001E2", "\u001E"],
    ["a\u001Fb\n1\u001F2", "\u001F"],
  ])("finds the delimiter of %j", (text, delimiter) => {
    expect(delimiterOf(text)).toBe(delimiter);
  });

  it("ignores delimiters inside quotes", () => {
    expect(delimiterOf('"a,b,c";d\n"1,2,3";4\n"x,y";z')).toBe(";");
  });

  it("prefers the candidate that splits records most consistently", () => {
    expect(delimiterOf("a,b;c\nd,e;f;g")).toBe(",");
  });

  it("prefers more fields when two split equally consistently", () => {
    expect(delimiterOf("a;b;c,d\ne;f;g,h")).toBe(";");
  });

  it("gives a tie to the earlier candidate", () => {
    expect(delimiterOf("a;b,c\nd;e,f")).toBe(",");
  });

  it("leaves out blank lines and comments", () => {
    const hashed = { ...BASE, comment: "#" };
    expect(detectCsvDelimiter("a;b\n\n#x,y,z,w\nc;d", hashed, CSV_DELIMITER_CANDIDATES, 10, true)?.delimiter).toBe(";");
  });

  it("falls back to the first candidate, with an issue, when none splits the records", () => {
    expect(detectCsvDelimiter("one\ntwo", BASE, [";", ","], 10, true)).toEqual({
      delimiter: ";",
      issues: [{ kind: "undetectable-delimiter", fallback: ";" }],
    });
    expect(detectCsvDelimiter("", BASE, CSV_DELIMITER_CANDIDATES, 10, true)?.issues).toHaveLength(1);
  });

  it("waits for enough records, then answers from the first ones only", () => {
    expect(detectCsvDelimiter("a;b\nc;d\n", BASE, CSV_DELIMITER_CANDIDATES, 3, false)).toBeUndefined();
    expect(detectCsvDelimiter("a;b\nc;d\ne;f\n", BASE, CSV_DELIMITER_CANDIDATES, 3, false)?.delimiter).toBe(";");
    expect(detectCsvDelimiter("a;b\nc;d\ne;f\ng,h,i,j,k", BASE, CSV_DELIMITER_CANDIDATES, 3, false)?.delimiter).toBe(";");
  });

  it("answers from a full sample even with fewer records", () => {
    const long = `a;${"x".repeat(CSV_DETECTION_SAMPLE_CHARS)}`;
    expect(detectCsvDelimiter(long, BASE, CSV_DELIMITER_CANDIDATES, 10, false)?.delimiter).toBe(";");
  });
});

describe("dialect detection", () => {
  it("detects both when both are auto", () => {
    expect(detectCsvDialect("a;b\r\nc;d", parseOptions(), true)).toEqual({
      dialect: { delimiter: ";", newline: "\r\n", quote: '"', escape: '"', comment: "" },
      issues: [],
    });
  });

  it("keeps what the options fix", () => {
    const fixed = parseOptions({ delimiter: "|", newline: "\r", comment: "#" });
    expect(detectCsvDialect("a;b", fixed, false)?.dialect).toEqual({
      delimiter: "|",
      newline: "\r",
      quote: '"',
      escape: '"',
      comment: "#",
    });
    expect(detectCsvDialect("a;b", parseOptions({ delimiter: ";" }), true)?.dialect.newline).toBe("\n");
  });

  it("waits while the line ending or the delimiter could still change", () => {
    expect(detectCsvDialect("a;b", parseOptions(), false)).toBeUndefined();
    expect(detectCsvDialect("a;b\n", parseOptions({ newline: "\n", detectionRows: 2 }), false)).toBeUndefined();
  });

  it("reports an undetectable delimiter", () => {
    expect(detectCsvDialect("one", parseOptions(), true)?.issues).toEqual([{ kind: "undetectable-delimiter", fallback: "," }]);
  });
});

describe("blank records", () => {
  it("are one empty field", () => {
    expect(isBlankCsvRecord([""])).toBe(true);
    expect(isBlankCsvRecord(["", ""])).toBe(false);
    expect(isBlankCsvRecord([" "])).toBe(false);
  });
});
