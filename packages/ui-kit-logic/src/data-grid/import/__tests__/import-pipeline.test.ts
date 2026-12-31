import { describe, expect, it } from "vite-plus/test";

import type {
  CommitOutcome,
  FileSource,
  ImportProgress,
  ImportRecordParser,
  ParseContext,
  ParseOutcome,
} from "../../ports/import-ports";
import {
  parseImportFile,
  previewImport,
  retryImport,
  runImport,
  type PendingCommit,
  type RunImportCommand,
} from "../import-pipeline";
import { jsonImportParser } from "../json-import";
import { importKey, type ImportDefinition } from "../row-validation";
import { memoryFileSource } from "../source-bytes";
import { CONTACT_FIELDS, ContactSchema, parsedTable, RecordingCommitter, textSource, type Contact } from "./import-fixtures";

const CONTACTS_JSON = JSON.stringify([
  { "E-mail": "ada@example.com", "Full name": "Ada", Age: 36, Active: "yes", Joined: "2027-01-01" },
  { "E-mail": "bad", "Full name": "Bob", Age: 1, Active: "no", Joined: "2027-01-02" },
]);

/** A parser of `kind` that answers with a fixed outcome and records what it was given. */
function fixedParser(kind: ImportRecordParser["kind"], outcome: ParseOutcome, seen: ParseContext[] = []): ImportRecordParser {
  return {
    kind,
    parse: (_source: FileSource, context: ParseContext): Promise<ParseOutcome> => {
      seen.push(context);
      return Promise.resolve(outcome);
    },
  };
}

const ONE_ROW_TABLE = parsedTable(["a"], [["x"]]);

describe("parseImportFile", () => {
  it("parses by what the bytes are, and warns when the name and media type claim otherwise", async () => {
    const parsed = await parseImportFile(textSource(CONTACTS_JSON, "contacts.xlsx", ""), { parsers: [jsonImportParser()] });
    expect(parsed.ok && parsed.kind).toBe("json");
    expect(parsed.ok && parsed.table.rows.length).toBe(2);
    expect(parsed.ok && parsed.warnings.map((warning) => warning.code)).toEqual(["content-type-mismatch"]);
  });

  it("never trusts a spoofed media type: a binary claiming to be JSON is refused", async () => {
    const spoofed = memoryFileSource(Uint8Array.from([0x7f, 0x45, 0x4c, 0x46, 0, 1]), "rows.json", "application/json");
    expect(await parseImportFile(spoofed, { parsers: [jsonImportParser()] })).toEqual({
      ok: false,
      error: { code: "unsupported-content", message: "The file is not a spreadsheet, CSV or JSON file." },
    });
  });

  it("names content the grid does not import", async () => {
    const codes = await Promise.all(
      [
        new Uint8Array(0),
        Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
        new TextEncoder().encode("%PDF-1.4"),
        Uint8Array.from([0xff, 0xfe]),
      ].map(async (bytes: Uint8Array) => {
        const result = await parseImportFile(memoryFileSource(bytes, "x", ""), { parsers: [] });
        return result.ok ? "" : result.error.code;
      }),
    );
    expect(codes).toEqual(["empty-file", "legacy-xls", "unsupported-content", "not-utf8"]);
  });

  it("parses an XLSX by its ZIP signature with the xlsx parser", async () => {
    const zip = memoryFileSource(Uint8Array.from([0x50, 0x4b, 0x03, 0x04]), "book", "");
    const parser = fixedParser("xlsx", { ok: true, table: ONE_ROW_TABLE, warnings: [] });
    expect(await parseImportFile(zip, { parsers: [jsonImportParser(), parser] })).toMatchObject({ ok: true, kind: "xlsx" });
  });

  it("refuses a kind without a parser or outside what the import accepts", async () => {
    const csv = textSource("a,b\n1,2", "a.csv", "text/csv");
    expect(await parseImportFile(csv, { parsers: [jsonImportParser()] })).toMatchObject({
      ok: false,
      error: { code: "unsupported-content" },
    });
    const textParser = fixedParser("text", { ok: true, table: ONE_ROW_TABLE, warnings: [] });
    expect(await parseImportFile(csv, { parsers: [textParser], accept: ["json"] })).toMatchObject({
      ok: false,
      error: { message: "This import does not take text files." },
    });
    expect(await parseImportFile(csv, { parsers: [textParser], accept: ["text"] })).toMatchObject({ ok: true, kind: "text" });
  });

  it("refuses a file over the byte limit before reading it, and stops when cancelled", async () => {
    const source = textSource(CONTACTS_JSON);
    expect(await parseImportFile(source, { parsers: [jsonImportParser()], limits: { maxBytes: 10 } })).toMatchObject({
      ok: false,
      error: { code: "too-large" },
    });
    expect(await parseImportFile(source, { parsers: [jsonImportParser()], signal: AbortSignal.abort() })).toMatchObject({
      ok: false,
      error: { code: "cancelled" },
    });
  });

  it("passes the limits, zone and progress to the parser, and checks the limits again on what it returns", async () => {
    const seen: ParseContext[] = [];
    const progress: ImportProgress[] = [];
    const parser = fixedParser("json", { ok: true, table: parsedTable(["a"], [["1"], ["2"]]), warnings: [] }, seen);
    const result = await parseImportFile(textSource("[]"), {
      parsers: [parser],
      limits: { maxRows: 1 },
      timeZone: "Asia/Kuala_Lumpur",
      onProgress: (step: ImportProgress) => progress.push(step),
    });
    expect(result).toMatchObject({ ok: false, error: { code: "too-many-rows" } });
    expect(seen.at(0)?.limits.maxRows).toBe(1);
    expect(seen.at(0)?.timeZone).toBe("Asia/Kuala_Lumpur");
    expect(seen.at(0)?.onProgress).toBeDefined();
  });

  it("returns a parser's error, and falls back to the default limits when they are not usable", async () => {
    const failing = fixedParser("json", { ok: false, error: { code: "invalid-json", message: "No." } });
    expect(await parseImportFile(textSource("[]"), { parsers: [failing] })).toEqual({
      ok: false,
      error: { code: "invalid-json", message: "No." },
    });
    const seen: ParseContext[] = [];
    const ok = fixedParser("json", { ok: true, table: ONE_ROW_TABLE, warnings: [{ code: "w", message: "W" }] }, seen);
    const result = await parseImportFile(textSource("[]"), { parsers: [ok], limits: { maxRows: -1 } });
    expect(result.ok && result.warnings.map((warning) => warning.code)).toEqual(["limits-invalid", "w"]);
    expect(seen.at(0)?.limits.maxRows).toBe(500_000);
    expect(seen.at(0)?.timeZone).toBe("UTC");
  });
});

describe("previewImport", () => {
  it("shows a sample, each column's declared or inferred type, and the suggested mapping", async () => {
    const parsed = await parseImportFile(textSource(CONTACTS_JSON), { parsers: [jsonImportParser()] });
    if (!parsed.ok) {
      throw new Error(parsed.error.message);
    }
    const preview = previewImport(parsed.table, CONTACT_FIELDS, { sampleSize: 1 });
    expect(preview.headers).toEqual(["E-mail", "Full name", "Age", "Active", "Joined"]);
    expect(preview.sampleRows.length).toBe(1);
    expect(preview.rowCount).toBe(2);
    expect(preview.inferredTypes).toEqual(["text", "text", "number", "boolean", "date"]);
    expect(preview.suggestedMapping.map((entry) => entry.source)).toEqual([0, 1, 2, 3, 4]);
    const declared = previewImport({ ...ONE_ROW_TABLE, columnTypes: ["number"] }, [], {
      number: { decimal: "," },
      timeZone: "UTC",
    });
    expect(declared.inferredTypes).toEqual(["number"]);
    expect(previewImport({ ...ONE_ROW_TABLE, columnTypes: [] }, []).sampleRows.length).toBe(1);
  });
});

const TABLE = parsedTable(
  ["Email", "Name", "Age"],
  [
    ["ada@example.com", "Ada", 36],
    ["bad", "Bob", 1],
    ["grace@example.com", "Grace", 2],
  ],
);

const DEFINITION: ImportDefinition<Contact> = { fields: CONTACT_FIELDS, schema: ContactSchema, keyFields: ["email"] };

const MAPPING: RunImportCommand["mapping"] = [
  { fieldId: "email", source: 0 },
  { fieldId: "name", source: 1 },
  { fieldId: "age", source: 2 },
];

/** The run-import command in `mode`. */
function command(mode: RunImportCommand["mode"]): RunImportCommand {
  return { kind: "run-import", mapping: MAPPING, mode };
}

describe("runImport", () => {
  it("partial: commits the valid rows and reports the invalid ones", async () => {
    const committer = new RecordingCommitter(false);
    const result = await runImport(command("partial"), TABLE, DEFINITION, committer);
    expect(result).toMatchObject({ kind: "committed", mode: "partial", committed: 2 });
    expect(result.kind === "committed" && result.errors.map((error) => error.sourceRow)).toEqual([3]);
    expect(committer.batches.map((batch) => [batch.mode, batch.records.map((record) => record.sourceRow)])).toEqual([
      ["partial", [2, 4]],
    ]);
  });

  it("atomic: commits nothing when any row is invalid", async () => {
    const committer = new RecordingCommitter(true);
    const result = await runImport(command("atomic"), TABLE, DEFINITION, committer);
    expect(result.kind === "rejected" && result.errors.map((error) => error.code)).toEqual(["invalid"]);
    expect(committer.batches).toEqual([]);
  });

  it("atomic: commits every row in one batch when all are valid, and needs a committer that supports it", async () => {
    const valid = { ...TABLE, rows: TABLE.rows.filter((row) => row.sourceRow !== 3) };
    const committer = new RecordingCommitter(true);
    expect(await runImport(command("atomic"), valid, DEFINITION, committer)).toEqual({
      kind: "committed",
      mode: "atomic",
      committed: 2,
      errors: [],
    });
    expect(committer.batches.map((batch) => batch.mode)).toEqual(["atomic"]);
    expect(await runImport(command("atomic"), valid, DEFINITION, new RecordingCommitter(false))).toEqual({
      kind: "atomic-unsupported",
    });
  });

  it("atomic: rows the committer refuses mean nothing was saved", async () => {
    const valid = { ...TABLE, rows: TABLE.rows.filter((row) => row.sourceRow !== 3) };
    const committer = new RecordingCommitter(true, [{ kind: "committed", rejected: [{ sourceRow: 4, message: "Forbidden." }] }]);
    expect(await runImport(command("atomic"), valid, DEFINITION, committer)).toEqual({
      kind: "rejected",
      errors: [{ sourceRow: 4, fieldId: null, code: "rejected", message: "Forbidden." }],
    });
  });

  it("partial: rows the committer refuses join the errors", async () => {
    const committer = new RecordingCommitter(false, [{ kind: "committed", rejected: [{ sourceRow: 2, message: "Exists." }] }]);
    const result = await runImport(command("partial"), TABLE, DEFINITION, committer);
    expect(result).toMatchObject({ kind: "committed", committed: 1 });
    expect(result.kind === "committed" && result.errors.map((error) => error.code)).toEqual(["invalid", "rejected"]);
  });

  it("reports an invalid mapping before validating anything", async () => {
    const committer = new RecordingCommitter(false);
    const result = await runImport({ kind: "run-import", mapping: [], mode: "partial" }, TABLE, DEFINITION, committer);
    expect(result.kind === "invalid-mapping" && result.issues.map((issue) => issue.code)).toEqual(["required-unmapped"]);
  });

  it("cancels during validation, committing nothing", async () => {
    const committer = new RecordingCommitter(false);
    expect(await runImport(command("partial"), TABLE, DEFINITION, committer, { signal: AbortSignal.abort() })).toEqual({
      kind: "cancelled",
    });
    expect(committer.batches).toEqual([]);
  });

  it("commits nothing, successfully, when no row is valid", async () => {
    const committer = new RecordingCommitter(false);
    const result = await runImport(command("partial"), { ...TABLE, rows: TABLE.rows.slice(1, 2) }, DEFINITION, committer);
    expect(result).toMatchObject({ kind: "committed", committed: 0 });
    expect(committer.batches).toEqual([]);
  });

  it("finds duplicates against the existing keys", async () => {
    const committer = new RecordingCommitter(false);
    const definition = { ...DEFINITION, existingKeys: new Set([importKey(["grace@example.com"])]) };
    const result = await runImport(command("partial"), TABLE, definition, committer);
    expect(result.kind === "committed" && result.errors.map((error) => error.code)).toEqual(["invalid", "duplicate-existing"]);
  });
});

describe("retryImport", () => {
  it("returns a retryable failure with what to commit again, and commits it on retry without re-reading", async () => {
    const progress: ImportProgress[] = [];
    const committer = new RecordingCommitter(false, [{ kind: "failed", message: "Offline.", retryable: true }]);
    const first = await runImport(command("partial"), TABLE, DEFINITION, committer);
    if (first.kind !== "failed" || first.retry === null) {
      throw new Error("expected a retryable failure");
    }
    expect(first.message).toBe("Offline.");
    const second = await retryImport(first.retry, committer, { onProgress: (step: ImportProgress) => progress.push(step) });
    expect(second).toMatchObject({ kind: "committed", committed: 2 });
    expect(committer.batches.length).toBe(2);
    expect(progress).toEqual([
      { phase: "committing", done: 0, total: 2 },
      { phase: "committing", done: 2, total: 2 },
    ]);
  });

  it("gives no retry for a failure that cannot succeed, and treats a thrown error as retryable", async () => {
    const pending: PendingCommit<Contact> = {
      mode: "partial",
      records: [{ sourceRow: 2, record: { email: "a@example.com", name: null, age: null, active: null, joinedAt: null } }],
      errors: [],
    };
    expect(
      await retryImport(pending, new RecordingCommitter(false, [{ kind: "failed", message: "Forbidden.", retryable: false }])),
    ).toEqual({
      kind: "failed",
      message: "Forbidden.",
      retry: null,
    });
    expect(await retryImport(pending, new RecordingCommitter(false, [new Error("Network down.")]))).toEqual({
      kind: "failed",
      message: "Network down.",
      retry: pending,
    });
  });

  it("is cancelled when the committer throws after a cancel", async () => {
    const pending: PendingCommit<Contact> = {
      mode: "atomic",
      records: [{ sourceRow: 2, record: { email: "a@example.com", name: null, age: null, active: null, joinedAt: null } }],
      errors: [],
    };
    const controller = new AbortController();
    controller.abort();
    expect(
      await retryImport(pending, new RecordingCommitter(true, [new Error("aborted")]), { signal: controller.signal }),
    ).toEqual({ kind: "cancelled" });
    const thrownText = {
      supportsAtomic: true,
      commit: (): Promise<CommitOutcome> => Promise.reject("text"),
    };
    expect(await retryImport(pending, thrownText)).toMatchObject({ kind: "failed", message: "text" });
  });
});
