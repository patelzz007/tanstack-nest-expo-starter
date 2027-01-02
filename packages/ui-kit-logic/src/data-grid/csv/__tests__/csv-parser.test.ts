import { describe, expect, it } from "vite-plus/test";

import { CSV_DETECTION_SAMPLE_CHARS } from "../csv-dialect";
import type { CsvParseOptionsInput } from "../csv-options";
import {
  abortCsvParser,
  createCsvParser,
  createCsvParserState,
  csvParseMeta,
  endCsvParser,
  parseCsv,
  pauseCsvParser,
  pushCsvChunk,
  resumeCsvParser,
  type CsvParseResult,
  type CsvParserState,
  type CsvRow,
} from "../csv-parser";
import { csvDynamicTyping } from "../csv-typing";
import { parseOptions } from "./csv-test-options";

/** The raw fields of every row. */
function fieldsOf(rows: readonly CsvRow[]): (readonly string[])[] {
  return rows.map((row: CsvRow): readonly string[] => row.fields);
}

/** Parses a text in one piece. */
function parse(text: string, input: CsvParseOptionsInput = {}): CsvParseResult {
  return parseCsv(text, parseOptions(input));
}

/** Parses a text pushed in the given pieces. */
function parsePieces(pieces: readonly string[], input: CsvParseOptionsInput = {}): CsvParseResult {
  const parser = createCsvParser(parseOptions(input));
  const rows: CsvRow[] = [];
  for (const piece of pieces) rows.push(...parser.push(piece));
  const ended = parser.end();
  return { ...ended, rows: [...rows, ...ended.rows] };
}

describe("parsing CSV", () => {
  it("detects a comma and CRLF by default, and reports a complete parse", () => {
    const result = parseCsv("a,b\r\nc,d\r\n");
    expect(fieldsOf(result.rows)).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
    expect(result.stop).toEqual({ kind: "complete" });
    expect(result.issues).toEqual([]);
    expect(result.meta).toEqual({
      dialect: { delimiter: ",", newline: "\r\n" },
      fields: undefined,
      rowCount: 2,
      recordCount: 2,
      byteCount: 10,
    });
  });

  it("numbers rows among the data and records among the whole file", () => {
    const result = parse("#note\nid\n\n1\n2", { header: true, comment: "#", skipEmpty: "empty" });
    expect(result.rows.map((row: CsvRow): [number, number] => [row.row, row.record])).toEqual([
      [1, 4],
      [2, 5],
    ]);
  });

  it("detects a semicolon, a tab and a pipe", () => {
    expect(parse("a;b\n1;2").meta.dialect?.delimiter).toBe(";");
    expect(parse("a\tb\n1\t2").meta.dialect?.delimiter).toBe("\t");
    expect(parse("a|b\n1|2").meta.dialect?.delimiter).toBe("|");
  });

  it("reports an undetectable delimiter and reads with a comma", () => {
    const result = parse("one\ntwo");
    expect(result.issues).toEqual([{ kind: "undetectable-delimiter", fallback: "," }]);
    expect(fieldsOf(result.rows)).toEqual([["one"], ["two"]]);
  });

  it("reads an empty input as no rows", () => {
    const result = parseCsv("");
    expect(result.rows).toEqual([]);
    expect(result.stop).toEqual({ kind: "complete" });
  });

  it("strips a byte order mark at the start only", () => {
    expect(fieldsOf(parse("\uFEFFa,b").rows)).toEqual([["a", "b"]]);
    expect(fieldsOf(parsePieces(["", "\uFEFFa,b"]).rows)).toEqual([["a", "b"]]);
    expect(fieldsOf(parsePieces(["a,", "\uFEFFb"]).rows)).toEqual([["a", "\uFEFFb"]]);
  });

  describe("header rows", () => {
    it("name the columns, and give each row its values by name in a Map", () => {
      const result = parse("id,name\n1,Ada", { header: true });
      expect(result.meta.fields).toEqual(["id", "name"]);
      const row = result.rows.at(0);
      expect(row?.byName).toBeInstanceOf(Map);
      expect([...(row?.byName ?? [])]).toEqual([
        ["id", "1"],
        ["name", "Ada"],
      ]);
    });

    it("make duplicate names unique and report each rename", () => {
      const result = parse("a,a,a_1,a\n1,2,3,4", { header: true });
      expect(result.meta.fields).toEqual(["a", "a_1", "a_1_1", "a_2"]);
      expect(result.issues).toEqual([
        { kind: "renamed-header", column: 1, from: "a", to: "a_1", reason: "duplicate" },
        { kind: "renamed-header", column: 2, from: "a_1", to: "a_1_1", reason: "duplicate" },
        { kind: "renamed-header", column: 3, from: "a", to: "a_2", reason: "duplicate" },
      ]);
    });

    it("rename the object keys a prototype could be reached through", () => {
      const result = parse("__proto__,constructor,prototype\n1,2,3", { header: true });
      expect(result.meta.fields).toEqual(["__proto___1", "constructor_1", "prototype_1"]);
      expect(result.issues.map((issue) => (issue.kind === "renamed-header" ? issue.reason : ""))).toEqual([
        "reserved",
        "reserved",
        "reserved",
      ]);
      const record = Object.fromEntries(result.rows.at(0)?.byName ?? []);
      expect(Object.getPrototypeOf(record)).toBe(Object.prototype);
      expect(Object.keys(record)).toEqual(["__proto___1", "constructor_1", "prototype_1"]);
    });

    it("map names before making them unique", () => {
      const result = parse(" A , a \n1,2", { header: true, mapHeader: (name: string): string => name.trim().toLowerCase() });
      expect(result.meta.fields).toEqual(["a", "a_1"]);
    });

    it("report rows with too few or too many fields, and keep them", () => {
      const result = parse("a,b\n1\n1,2,3", { header: true });
      expect(fieldsOf(result.rows)).toEqual([["1"], ["1", "2", "3"]]);
      expect(result.issues).toEqual([
        { kind: "too-few-fields", row: 1, record: 2, expected: 2, actual: 1 },
        { kind: "too-many-fields", row: 2, record: 3, expected: 2, actual: 3 },
      ]);
      expect([...(result.rows.at(1)?.byName.keys() ?? [])]).toEqual(["a", "b"]);
    });

    it("report quote problems in the header with no row", () => {
      const result = parse('"a"x,b\n1,"2', { header: true, delimiter: "," });
      expect(result.issues).toEqual([
        { kind: "invalid-quote", row: null, record: 1, column: 0 },
        { kind: "missing-quote", row: 1, record: 2, column: 1 },
      ]);
    });

    it("are read after skipped blank lines", () => {
      expect(parse("\n\na,b\n1,2", { header: true, skipEmpty: "empty" }).meta.fields).toEqual(["a", "b"]);
    });
  });

  it("checks field counts against the first row when there is no header", () => {
    const result = parse("a,b\n1", { delimiter: "," });
    expect(result.issues).toEqual([{ kind: "too-few-fields", row: 2, record: 2, expected: 2, actual: 1 }]);
  });

  describe("empty records", () => {
    const text = "a\n\n \n,\nb";

    it("are kept by default", () => {
      expect(fieldsOf(parse(text, { delimiter: "," }).rows)).toEqual([["a"], [""], [" "], ["", ""], ["b"]]);
    });

    it("drop blank lines with empty", () => {
      expect(fieldsOf(parse(text, { delimiter: ",", skipEmpty: "empty" }).rows)).toEqual([["a"], [" "], ["", ""], ["b"]]);
    });

    it("drop every all-blank record with whitespace (Papa Parse's greedy)", () => {
      expect(fieldsOf(parse(text, { delimiter: ",", skipEmpty: "whitespace" }).rows)).toEqual([["a"], ["b"]]);
    });
  });

  it("skips comment lines", () => {
    const result = parse("# exported\na,b\n# middle\n1,2", { comment: "#" });
    expect(fieldsOf(result.rows)).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("types values with a transform, by column, never touching the raw fields", () => {
    const result = parse("n,flag,empty,text\n1.5,true,,x", { header: true, transform: csvDynamicTyping() });
    const row = result.rows.at(0);
    expect(row?.values).toEqual([1.5, true, null, "x"]);
    expect(row?.fields).toEqual(["1.5", "true", "", "x"]);
    expect(row?.byName.get("n")).toBe(1.5);
    const noHeader = parse("1,2", { transform: csvDynamicTyping({ decimalSeparator: ".", columns: [1] }) });
    expect(noHeader.rows.at(0)?.values).toEqual(["1", 2]);
  });

  it("stops after the preview's rows", () => {
    const result = parse("h\n1\n2\n3", { header: true, preview: 2 });
    expect(fieldsOf(result.rows)).toEqual([["1"], ["2"]]);
    expect(result.stop).toEqual({ kind: "preview", rows: 2 });
    expect(parse("1\n2", { preview: 2, delimiter: "," }).stop).toEqual({ kind: "preview", rows: 2 });
  });

  describe("limits", () => {
    it("read exactly the row limit", () => {
      const result = parse("1\n2\n", { maxRows: 2, delimiter: "," });
      expect(result.rows).toHaveLength(2);
      expect(result.stop).toEqual({ kind: "complete" });
    });

    it("stop past the row limit with an issue, keeping the rows before it", () => {
      const result = parse("h\n1\n2\n3", { maxRows: 2, header: true });
      expect(fieldsOf(result.rows)).toEqual([["1"], ["2"]]);
      expect(result.stop).toEqual({ kind: "row-limit", limit: 2 });
      expect(result.issues).toContainEqual({ kind: "row-limit", limit: 2 });
      expect(parse("1\n2\n3", { maxRows: 2, delimiter: "," }).stop).toEqual({ kind: "row-limit", limit: 2 });
    });

    it("stop past the byte limit with an issue, dropping the half-read row", () => {
      const result = parse("a,b\nc,d\ne,f", { maxBytes: 9, delimiter: "," });
      expect(fieldsOf(result.rows)).toEqual([
        ["a", "b"],
        ["c", "d"],
      ]);
      expect(result.stop).toEqual({ kind: "byte-limit", limit: 9 });
      expect(result.issues).toContainEqual({ kind: "byte-limit", limit: 9 });
      expect(result.meta.byteCount).toBe(9);
    });

    it("count bytes in UTF-8, the byte order mark included, and never split a character", () => {
      const result = parse("\uFEFFé,€\n1,2", { maxBytes: 11, delimiter: "," });
      expect(fieldsOf(result.rows)).toEqual([["é", "€"]]);
      expect(result.meta.byteCount).toBe(11);
      expect(parse("€", { maxBytes: 2, delimiter: "," }).meta.byteCount).toBe(0);
    });

    it("read exactly the byte limit", () => {
      expect(parse("a,b", { maxBytes: 3 }).stop).toEqual({ kind: "complete" });
    });

    it("detect the dialect from what fits when the limit is reached first", () => {
      const result = parsePieces(["a;b;c\n1;2;3\n4;5;6"], { maxBytes: 13 });
      expect(result.meta.dialect?.delimiter).toBe(";");
      expect(result.stop).toEqual({ kind: "byte-limit", limit: 13 });
    });

    it("count a surrogate pair split across chunks once, as four bytes", () => {
      const split = parsePieces(["a,\uD83D", "\uDE00"], { delimiter: "," });
      expect(fieldsOf(split.rows)).toEqual([["a", "😀"]]);
      expect(split.meta.byteCount).toBe(6);
      expect(parsePieces(["\uD83D", "\uDE00"], { delimiter: ",", maxBytes: 3 }).meta.byteCount).toBe(0);
    });

    it("keep a high surrogate that ends the input as text", () => {
      const lone = parsePieces(["a\uD83D"], { delimiter: "," });
      expect(fieldsOf(lone.rows)).toEqual([["a\uD83D"]]);
      expect(lone.meta.byteCount).toBe(4);
    });

    it("ignore every chunk after the limit", () => {
      const parser = createCsvParser(parseOptions({ maxBytes: 2, delimiter: ",", newline: "\n" }));
      parser.push("abc\n");
      expect(parser.push("d\n")).toEqual([]);
      expect(parser.end().stop).toEqual({ kind: "byte-limit", limit: 2 });
    });
  });

  describe("streaming", () => {
    it("gives the same rows, issues and progress however the text is chunked", () => {
      const text = '\uFEFFid;"na;me";x\r\n1;"multi\r\nline";\r\n2;"a""b"c;\r\n\r\n3;"open';
      const input: CsvParseOptionsInput = { header: true };
      const whole = parse(text, input);
      for (let cut = 0; cut <= text.length; cut++) {
        expect(parsePieces([text.slice(0, cut), text.slice(cut)], input)).toEqual(whole);
      }
      expect(parsePieces(text.split(""), input)).toEqual(whole);
    });

    it("waits for enough records to detect the delimiter, then returns rows as they complete", () => {
      const parser = createCsvParser(parseOptions({ detectionRows: 2 }));
      expect(parser.push("a;b\n")).toEqual([]);
      expect(parser.progress().dialect).toBeUndefined();
      expect(fieldsOf(parser.push("c;d\ne;"))).toEqual([
        ["a", "b"],
        ["c", "d"],
      ]);
      expect(parser.progress().dialect).toEqual({ delimiter: ";", newline: "\n" });
      expect(fieldsOf(parser.end().rows)).toEqual([["e", ""]]);
    });

    it("detects from a full sample when the first line is long", () => {
      const parser = createCsvParser(parseOptions({ newline: "\n" }));
      const rows = parser.push(`a;${"x".repeat(CSV_DETECTION_SAMPLE_CHARS)}\n1;2`);
      expect(rows).toHaveLength(1);
      expect(parser.progress().dialect?.delimiter).toBe(";");
    });

    it("starts scanning at once when the dialect is fixed", () => {
      const parser = createCsvParser(parseOptions({ delimiter: ",", newline: "\n" }));
      expect(parser.progress().dialect).toEqual({ delimiter: ",", newline: "\n" });
      expect(fieldsOf(parser.push("a\nb"))).toEqual([["a"]]);
    });

    it("buffers chunks while paused and scans them on resume", () => {
      const parser = createCsvParser(parseOptions({ delimiter: ",", newline: "\n" }));
      parser.pause();
      expect(parser.push("a\nb\n")).toEqual([]);
      expect(fieldsOf(parser.resume())).toEqual([["a"], ["b"]]);
      expect(parser.progress().rowCount).toBe(2);
    });

    it("reads what was buffered when the input ends while paused", () => {
      const parser = createCsvParser(parseOptions({ delimiter: ",", newline: "\n" }));
      parser.pause();
      parser.push("a\nb");
      expect(fieldsOf(parser.end().rows)).toEqual([["a"], ["b"]]);
    });

    it("stops at the byte limit reached while paused", () => {
      const parser = createCsvParser(parseOptions({ delimiter: ",", newline: "\n", maxBytes: 3 }));
      parser.pause();
      parser.push("a\nbc\n");
      const ended = parser.end();
      expect(fieldsOf(ended.rows)).toEqual([["a"]]);
      expect(ended.stop).toEqual({ kind: "byte-limit", limit: 3 });
    });

    it("aborts: later chunks are ignored and the end says aborted", () => {
      const parser = createCsvParser(parseOptions({ delimiter: ",", newline: "\n" }));
      parser.push("a\nb");
      parser.abort();
      expect(parser.push("c\n")).toEqual([]);
      expect(parser.resume()).toEqual([]);
      const ended = parser.end();
      expect(ended.rows).toEqual([]);
      expect(ended.stop).toEqual({ kind: "aborted" });
    });

    it("aborts through a signal", () => {
      const signal = { aborted: false };
      const parser = createCsvParser(parseOptions({ delimiter: ",", newline: "\n" }), signal);
      expect(fieldsOf(parser.push("a\n"))).toEqual([["a"]]);
      signal.aborted = true;
      expect(parser.push("b\n")).toEqual([]);
      expect(parser.end().stop).toEqual({ kind: "aborted" });
    });

    it("collects every issue", () => {
      const parser = createCsvParser(parseOptions({ delimiter: ",", newline: "\n" }));
      parser.push('"a"x\n');
      expect(parser.issues()).toEqual([{ kind: "invalid-quote", row: 1, record: 1, column: 0 }]);
      expect(parser.end().issues).toHaveLength(1);
    });

    it("uses the default options", () => {
      expect(fieldsOf(createCsvParser().end().rows)).toEqual([]);
    });
  });

  describe("the pure steps", () => {
    it("keep each state unchanged", () => {
      const start = createCsvParserState(parseOptions({ delimiter: ",", newline: "\n" }));
      const pushed = pushCsvChunk(start, "a\nb");
      expect(start.rowCount).toBe(0);
      expect(pushed.state.rowCount).toBe(1);
      expect(endCsvParser(pushed.state).rows).toHaveLength(1);
      expect(endCsvParser(pushed.state).rows).toHaveLength(1);
    });

    it("pause, resume and abort", () => {
      const paused: CsvParserState = pauseCsvParser(createCsvParserState());
      expect(paused.paused).toBe(true);
      const resumed = resumeCsvParser(pushCsvChunk(paused, "a,b\n").state);
      expect(resumed.state.paused).toBe(false);
      const aborted = abortCsvParser(resumed.state);
      expect(aborted.stop).toEqual({ kind: "aborted" });
      expect(abortCsvParser(aborted)).toBe(aborted);
      expect(resumeCsvParser(aborted).state).toBe(aborted);
      expect(endCsvParser(aborted).stop).toEqual({ kind: "aborted" });
    });

    it("report progress", () => {
      const state = pushCsvChunk(
        createCsvParserState(parseOptions({ header: true, delimiter: ",", newline: "\n" })),
        "a,b\n1,2\n",
      ).state;
      expect(csvParseMeta(state)).toEqual({
        dialect: { delimiter: ",", newline: "\n" },
        fields: ["a", "b"],
        rowCount: 1,
        recordCount: 2,
        byteCount: 8,
      });
    });

    it("stop on a preview reached by the last record", () => {
      const state = pushCsvChunk(createCsvParserState(parseOptions({ preview: 1, delimiter: ",", newline: "\n" })), "a").state;
      expect(endCsvParser(state).stop).toEqual({ kind: "preview", rows: 1 });
    });
  });

  it("never throws on malformed input", () => {
    const inputs = ['"', '""', '"""', 'a"b"c', '",', '\n"\n', "\r", "\r\r\n", ",,,", '"a"b"c"', "\uFEFF", "\uD800"];
    for (const text of inputs) {
      expect(() => parseCsv(text)).not.toThrow();
    }
  });
});
