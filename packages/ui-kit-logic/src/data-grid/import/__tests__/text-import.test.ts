import { describe, expect, it } from "vite-plus/test";

import type { FileSource, ImportProgress, ParseContext } from "../../ports/import-ports";
import { parseImportFile } from "../import-pipeline";
import { DEFAULT_IMPORT_LIMITS, ImportLimitsSchema } from "../parsed-table";
import { memoryFileSource, SOURCE_CHUNK_BYTES } from "../source-bytes";
import { textImportParser } from "../text-import";
import { PARSE_CONTEXT, textSource } from "./import-fixtures";

/** A CSV source. */
function csv(text: string): FileSource {
  return textSource(text, "data.csv", "text/csv");
}

/** A context with some limits changed. */
function limited(limits: Partial<typeof DEFAULT_IMPORT_LIMITS>): ParseContext {
  return { limits: ImportLimitsSchema.parse(limits), timeZone: "UTC" };
}

describe("textImportParser", () => {
  it("is the text parser of the import port", () => {
    expect(textImportParser().kind).toBe("text");
  });

  it("reads an empty file as a table with no columns", async () => {
    const outcome = await textImportParser().parse(csv(""), PARSE_CONTEXT);
    expect(outcome.ok && outcome.table.headers).toEqual([]);
  });

  it("reads a header and rows as text cells, empty fields as empty, numbered as in the file", async () => {
    const outcome = await textImportParser().parse(csv("\uFEFFemail,age\r\nada@x.io,36\r\n\r\nbob@x.io,\r\n"), PARSE_CONTEXT);
    expect(outcome).toEqual({
      ok: true,
      table: {
        headers: ["email", "age"],
        keys: ["email", "age"],
        columnTypes: [null, null],
        rows: [
          {
            sourceRow: 2,
            cells: [
              { kind: "text", text: "ada@x.io" },
              { kind: "text", text: "36" },
            ],
          },
          { sourceRow: 4, cells: [{ kind: "text", text: "bob@x.io" }, { kind: "empty" }] },
        ],
      },
      warnings: [],
    });
  });

  it("detects a semicolon or a tab, and reports what it recovered from as warnings", async () => {
    const outcome = await textImportParser().parse(csv('a;a;b\n1;2\n3;4;5;6\n"x;y;z\n'), PARSE_CONTEXT);
    expect(outcome.ok && outcome.table.headers).toEqual(["a", "a_1", "b"]);
    expect(outcome.ok && outcome.table.rows.at(0)?.cells.at(2)).toEqual({ kind: "empty" });
    expect(outcome.ok && outcome.warnings.map((warning) => warning.code)).toEqual([
      "headers-renamed",
      "csv-missing-quote",
      "csv-too-few-fields",
      "csv-too-many-fields",
    ]);
    const tabs = await textImportParser().parse(csv("x\ty\n1\t2\n"), PARSE_CONTEXT);
    expect(tabs.ok && tabs.table.headers).toEqual(["x", "y"]);
  });

  it("streams the file in chunks, reporting progress, and decodes characters split across chunks", async () => {
    const row = "é,ü\n";
    const text = `h1,h2\n${row.repeat(Math.ceil(SOURCE_CHUNK_BYTES / 4) + 1)}`;
    const progress: ImportProgress[] = [];
    const outcome = await textImportParser().parse(csv(text), {
      ...PARSE_CONTEXT,
      onProgress: (step: ImportProgress) => {
        progress.push(step);
      },
    });
    expect(outcome.ok && outcome.table.rows.every((parsed) => parsed.cells.at(0)?.kind === "text")).toBe(true);
    expect(outcome.ok && outcome.table.rows.at(-1)?.cells).toEqual([
      { kind: "text", text: "é" },
      { kind: "text", text: "ü" },
    ]);
    expect(progress.length).toBeGreaterThan(1);
    expect(progress.at(0)?.phase).toBe("parsing");
  });

  it("refuses a file that is not UTF-8", async () => {
    const outcome = await textImportParser().parse(
      memoryFileSource(new Uint8Array([0x61, 0xff, 0x0a]), "x.csv", ""),
      PARSE_CONTEXT,
    );
    expect(outcome).toEqual({ ok: false, error: { code: "not-utf8", message: "The file is not UTF-8 text." } });
    const cut = await textImportParser().parse(memoryFileSource(new Uint8Array([0x61, 0x0a, 0xc3]), "x.csv", ""), PARSE_CONTEXT);
    expect(cut.ok ? "" : cut.error.code).toBe("not-utf8");
  });

  it("refuses a file over the limits, never truncating it", async () => {
    expect(await textImportParser().parse(csv("a\n1\n2\n3\n"), limited({ maxRows: 2 }))).toEqual({
      ok: false,
      error: { code: "too-many-rows", message: "The file has more than 2 rows, the most one import takes." },
    });
    const claimed = await textImportParser().parse(csv("a\n1\n"), limited({ maxBytes: 2 }));
    expect(claimed.ok ? "" : claimed.error.code).toBe("too-large");
    const big = new TextEncoder().encode(`a\n${"1\n".repeat(SOURCE_CHUNK_BYTES)}`);
    const lying: FileSource = { ...memoryFileSource(big, "x.csv", ""), size: 10 };
    const outcome = await textImportParser().parse(lying, limited({ maxBytes: 1000 }));
    expect(outcome.ok ? "" : outcome.error.code).toBe("too-large");
    const wide = await textImportParser().parse(csv("a,b,c\n1,2,3\n"), limited({ maxColumns: 2 }));
    expect(wide.ok ? "" : wide.error.code).toBe("too-many-columns");
  });

  it("stops when cancelled", async () => {
    const controller = new AbortController();
    controller.abort();
    const outcome = await textImportParser().parse(csv("a\n1\n"), { ...PARSE_CONTEXT, signal: controller.signal });
    expect(outcome.ok ? "" : outcome.error.code).toBe("cancelled");
  });

  it("is what the pipeline uses for a CSV file", async () => {
    const parsed = await parseImportFile(csv("email\nada@x.io\n"), { parsers: [textImportParser()] });
    expect(parsed.ok && parsed.kind).toBe("text");
    expect(parsed.ok && parsed.table.rows).toHaveLength(1);
  });
});
