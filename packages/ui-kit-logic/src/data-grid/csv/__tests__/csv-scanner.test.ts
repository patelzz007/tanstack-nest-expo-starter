import { describe, expect, it } from "vite-plus/test";

import type { CsvNewline } from "../csv-options";
import {
  CSV_SCAN_START,
  finishCsvScan,
  scanCsvText,
  type CsvDialect,
  type CsvScanControl,
  type CsvScannedRecord,
} from "../csv-scanner";

/** A comma dialect with RFC 4180 quoting, changed by `overrides`. */
function dialectOf(overrides: Partial<CsvDialect> = {}): CsvDialect {
  return { delimiter: ",", newline: "\n", quote: '"', escape: '"', comment: "", ...overrides };
}

/** Every record of the text fed in the given pieces, then ended. */
function scanAll(pieces: readonly string[], dialect: CsvDialect = dialectOf()): CsvScannedRecord[] {
  const records: CsvScannedRecord[] = [];
  const sink = (record: CsvScannedRecord): CsvScanControl => {
    records.push(record);
    return "continue";
  };
  let state = CSV_SCAN_START;
  for (const piece of pieces) state = scanCsvText(state, dialect, piece, sink).state;
  finishCsvScan(state, dialect, sink);
  return records;
}

/** The fields of every record, comments as `#`. */
function fieldsOf(records: readonly CsvScannedRecord[]): (readonly string[] | "#")[] {
  return records.map((record: CsvScannedRecord): readonly string[] | "#" => (record.kind === "comment" ? "#" : record.fields));
}

/** The fields of the text, scanned in one piece. */
function scan(text: string, overrides: Partial<CsvDialect> = {}): (readonly string[] | "#")[] {
  return fieldsOf(scanAll([text], dialectOf(overrides)));
}

/** The quote issues of each record. */
function quoteIssuesOf(text: string, overrides: Partial<CsvDialect> = {}): IssueLabels[] {
  return scanAll([text], dialectOf(overrides)).map((record: CsvScannedRecord): IssueLabels =>
    record.kind === "comment" ? [] : record.quoteIssues.map((issue) => `${issue.kind}@${issue.column}`),
  );
}

/** A list of issue labels. */
type IssueLabels = readonly string[];

describe("the CSV scanner", () => {
  it("splits records at the line ending and fields at the delimiter", () => {
    expect(scan("a,b\nc,d")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
  });

  it("reads quoted fields with delimiters, doubled quotes and line breaks (RFC 4180)", () => {
    expect(scan('"a,b","say ""hi""","line 1\nline 2"\nx')).toEqual([["a,b", 'say "hi"', "line 1\nline 2"], ["x"]]);
  });

  it("keeps a quote inside an unquoted field as text", () => {
    expect(scan('5" disk,a "b" c')).toEqual([['5" disk', 'a "b" c']]);
  });

  it("reads empty fields, blank lines and a trailing delimiter", () => {
    expect(scan(",a,\n\n,")).toEqual([["", "a", ""], [""], ["", ""]]);
    expect(scan('""')).toEqual([[""]]);
  });

  it("reads no record after a final line ending, and none from empty input", () => {
    expect(scan("a\n")).toEqual([["a"]]);
    expect(scan("")).toEqual([]);
    expect(scan("\n")).toEqual([[""]]);
  });

  describe("line endings", () => {
    it.each<[CsvNewline, string]>([
      ["\n", "a\nb"],
      ["\r\n", "a\r\nb"],
      ["\r", "a\rb"],
    ])("end a record at %j", (newline, text) => {
      expect(scan(text, { newline })).toEqual([["a"], ["b"]]);
    });

    it("keep a lone CR or LF as text under CRLF", () => {
      expect(scan("a\rb\nc\r\nd", { newline: "\r\n" })).toEqual([["a\rb\nc"], ["d"]]);
      expect(scan("a,\rb", { newline: "\r\n" })).toEqual([["a", "\rb"]]);
      expect(scan("a\r", { newline: "\r\n" })).toEqual([["a\r"]]);
      expect(scan("\r\n\r\n", { newline: "\r\n" })).toEqual([[""], [""]]);
    });

    it("keep a CR as text under LF", () => {
      expect(scan("a\rb\nc", { newline: "\n" })).toEqual([["a\rb"], ["c"]]);
    });

    it("end a record at any of them under any, CRLF counting once", () => {
      expect(scan("a\r\nb\nc\rd\r\n", { newline: "any" })).toEqual([["a"], ["b"], ["c"], ["d"]]);
      expect(scan("a\r\rb", { newline: "any" })).toEqual([["a"], [""], ["b"]]);
    });

    it("hold a CR across pieces until the next character", () => {
      const crlf = dialectOf({ newline: "\r\n" });
      expect(fieldsOf(scanAll(["a\r", "\nb"], crlf))).toEqual([["a"], ["b"]]);
      expect(fieldsOf(scanAll(["a\r", "b"], crlf))).toEqual([["a\rb"]]);
      expect(fieldsOf(scanAll(["a\r", "\n"], dialectOf({ newline: "any" })))).toEqual([["a"]]);
      expect(fieldsOf(scanAll(['"a"\r', "\nb"], crlf))).toEqual([["a"], ["b"]]);
    });

    it("keep line endings inside quotes as text", () => {
      expect(scan('"a\r\nb"\r\nc', { newline: "\r\n" })).toEqual([["a\r\nb"], ["c"]]);
      expect(scan('"a\rb"\rc', { newline: "any" })).toEqual([["a\rb"], ["c"]]);
    });
  });

  describe("malformed quotes", () => {
    it("keep a field whose closing quote is followed by text as written, and report it", () => {
      expect(scan('"ab"c,d\ne')).toEqual([['"ab"c', "d"], ["e"]]);
      expect(quoteIssuesOf('x,"a""b" c')).toEqual([["invalid-quote@1"]]);
      expect(scan('x,"a""b" c')).toEqual([["x", '"a""b" c']]);
    });

    it("keep an unclosed quoted field as written, to the end, and report it", () => {
      expect(scan('a,"bc\nd,e')).toEqual([["a", '"bc\nd,e']]);
      expect(quoteIssuesOf('a,"bc')).toEqual([["missing-quote@1"]]);
    });

    it("treat a CR after a closing quote as text under LF", () => {
      expect(scan('"a"\rb')).toEqual([['"a"\rb']]);
      expect(scan('"a"\r', { newline: "\r\n" })).toEqual([['"a"\r']]);
    });
  });

  describe("a separate escape character", () => {
    const backslash = { escape: "\\" };

    it("escapes the quote and itself, and keeps any other pair as written", () => {
      expect(scan('"a\\"b\\\\c\\d"', backslash)).toEqual([['a"b\\c\\d']]);
    });

    it("is text outside quotes", () => {
      expect(scan("C:\\path,x", backslash)).toEqual([["C:\\path", "x"]]);
    });

    it("reads a doubled quote as a closing quote followed by text", () => {
      expect(scan('"a""b"', backslash)).toEqual([['"a""b"']]);
      expect(quoteIssuesOf('"a""b"', backslash)).toEqual([["invalid-quote@0"]]);
    });

    it("keeps a field that ends on an escape as written", () => {
      expect(scan('"a\\', backslash)).toEqual([['"a\\']]);
      expect(quoteIssuesOf('"a\\', backslash)).toEqual([["missing-quote@0"]]);
    });
  });

  describe("comments", () => {
    it("skip a record that starts with a one-character prefix, delimiters and quotes included", () => {
      expect(scan('#a,"b\nc\n#d', { comment: "#" })).toEqual(["#", ["c"], "#"]);
    });

    it("count only a prefix at the start of a record", () => {
      expect(scan("a#b\n #c", { comment: "#" })).toEqual([["a#b"], [" #c"]]);
    });

    it("match a longer prefix across pieces, and replay a partial match as text", () => {
      const slashes = dialectOf({ comment: "//" });
      expect(fieldsOf(scanAll(["/", "/ note\n/a,b\n/\n/"], slashes))).toEqual(["#", ["/a", "b"], ["/"], ["/"]]);
    });

    it("match a prefix of three characters one at a time", () => {
      expect(scan("REx\nREM y\nz", { comment: "REM" })).toEqual([["REx"], "#", ["z"]]);
    });

    it("replay a partial match that holds a delimiter or quote", () => {
      expect(scan("#,x\n#", { comment: "#!" })).toEqual([["#", "x"], ["#"]]);
      expect(scan('#!"a\nb', { comment: "#!" })).toEqual(["#", ["b"]]);
    });

    it("end at the record's line ending, under each line ending", () => {
      expect(scan("#a\rb\r\nc", { comment: "#", newline: "\r\n" })).toEqual(["#", ["c"]]);
      expect(scan("#a\r\nb\rc", { comment: "#", newline: "any" })).toEqual(["#", ["b"], ["c"]]);
      expect(scan("#a\r", { comment: "#", newline: "\r\n" })).toEqual(["#"]);
    });
  });

  it("stops where the sink says, and resumes from the returned state", () => {
    const records: CsvScannedRecord[] = [];
    const sink = (record: CsvScannedRecord): CsvScanControl => {
      records.push(record);
      return records.length === 1 ? "stop" : "continue";
    };
    const first = scanCsvText(CSV_SCAN_START, dialectOf(), "a\nb\nc", sink);
    expect(first.stopped).toBe(true);
    expect(fieldsOf(records)).toEqual([["a"]]);
    const rest = scanCsvText(first.state, dialectOf(), "", sink);
    expect(rest.stopped).toBe(false);
  });

  it("gives the same records however the text is split", () => {
    const text = '#c\r\nid,"na\r\nme",x\r\n1,"a""b",\r\n"open';
    const dialect = dialectOf({ newline: "\r\n", comment: "#" });
    const whole = scanAll([text], dialect);
    for (let cut = 0; cut <= text.length; cut++) {
      expect(scanAll([text.slice(0, cut), text.slice(cut)], dialect)).toEqual(whole);
    }
  });
});
