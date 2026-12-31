import { describe, expect, it } from "vite-plus/test";

import type {
  ExportFile,
  ExportWriteOptions,
  FileSink,
  ServerExport,
  ServerExportRequest,
  TableExportWriter,
  WrittenBytes,
} from "../../ports/export-ports";
import { executeExport, type ExportCommandInput, type ExportContext } from "../export-command";
import { jsonExportWriter } from "../export-writers";
import { JsonTableDocumentSchema, type JsonTableDocument } from "../json-format";
import type { TableDocument } from "../table-document";
import { INVOICE_COLUMNS, INVOICES, invoiceId, type Invoice } from "./export-fixtures";

/** The grid's query in these tests: a search text. */
interface Query {
  readonly search: string;
}

/** A sink that keeps what it is given. */
function memorySink(): FileSink & { readonly files: ExportFile[] } {
  const files: ExportFile[] = [];
  return {
    files,
    save: (file: ExportFile) => {
      files.push(file);
      return Promise.resolve();
    },
  };
}

/** A context over the fixtures, with `overrides`. */
function context(
  overrides: Partial<ExportContext<Invoice, Query>> = {},
): ExportContext<Invoice, Query> & { readonly sink: FileSink & { readonly files: ExportFile[] } } {
  return {
    title: "Invoices",
    columns: INVOICE_COLUMNS,
    rowId: invoiceId,
    currentPage: { kind: "rows", rows: INVOICES.slice(0, 2) },
    loadedRows: INVOICES,
    query: { search: "acme" },
    writers: [jsonExportWriter()],
    ...overrides,
    sink: memorySink(),
  };
}

/** The JSON envelope of the one file a sink received. */
function savedJson(sink: { readonly files: ExportFile[] }): JsonTableDocument {
  const file = sink.files.at(0);
  return JsonTableDocumentSchema.parse(JSON.parse(new TextDecoder().decode(file?.bytes ?? new Uint8Array())));
}

describe("executeExport: the current page and selected rows", () => {
  it("writes the current page with the format's writer and saves it under a safe name", async () => {
    const target = context();
    const outcome = await executeExport(
      { kind: "export", format: "json", rows: { kind: "current-page" }, fileName: "Q1/invoices" },
      target,
    );
    expect(outcome).toEqual({
      ok: true,
      fileName: "Q1 invoices.json",
      mediaType: "application/json",
      byteLength: target.sink.files.at(0)?.bytes.byteLength,
      rowCount: 2,
      warnings: [],
    });
    expect(savedJson(target.sink).rows.map((row) => (row.kind === "data" ? row.id : ""))).toEqual(["INV-1", "INV-2"]);
  });

  it("exports the pivot when the grid is pivoted", async () => {
    const target = context({
      pivot: {
        title: "Pivot",
        rowHeaders: ["Customer"],
        columns: [{ id: "total", path: ["Total"] }],
        valueType: "number",
        rows: [{ kind: "data", id: "acme", labels: ["Acme"], values: [10] }],
      },
    });
    await executeExport({ kind: "export", format: "json", rows: { kind: "current-page" } }, target);
    expect(savedJson(target.sink).rows).toEqual([
      { kind: "data", id: "acme", depth: 0, values: { "pivot-row-1": "Acme", total: 10 } },
    ]);
  });

  it("exports the selected rows that are loaded, in the grid's order, and says which were not", async () => {
    const target = context();
    const outcome = await executeExport(
      { kind: "export", format: "json", rows: { kind: "selected", rowIds: ["INV-3", "INV-1", "INV-404"] } },
      target,
    );
    expect(outcome.ok && outcome.warnings).toEqual([expect.objectContaining({ code: "selected-rows-not-loaded" })]);
    expect(savedJson(target.sink).rows.map((row) => (row.kind === "data" ? row.id : ""))).toEqual(["INV-1", "INV-3"]);
    const loaded = await executeExport(
      { kind: "export", format: "json", rows: { kind: "selected", rowIds: ["INV-2"] } },
      context(),
    );
    expect(loaded.ok && loaded.warnings).toEqual([]);
    expect(
      await executeExport({ kind: "export", format: "json", rows: { kind: "selected", rowIds: ["INV-404"] } }, context()),
    ).toEqual({
      ok: false,
      error: expect.objectContaining({ code: "nothing-selected" }),
    });
  });

  it("passes the columns scope and the zone to the writer", async () => {
    const seen: ExportWriteOptions[] = [];
    const documents: TableDocument[] = [];
    const spy: TableExportWriter = {
      format: "xlsx",
      mediaType: "x",
      extension: "xlsx",
      write: (document: TableDocument, options: ExportWriteOptions): Promise<WrittenBytes> => {
        documents.push(document);
        seen.push(options);
        return Promise.resolve({ bytes: new Uint8Array([1]), warnings: [] });
      },
    };
    const columns = INVOICE_COLUMNS.map((column) => (column.id === "secret" ? { ...column, exportable: true } : column));
    await executeExport(
      {
        kind: "export",
        format: "xlsx",
        rows: { kind: "current-page" },
        columns: "all-permitted",
        values: "formatted",
        formulas: "keep",
      },
      context({ writers: [spy], columns, timeZone: "Asia/Kuala_Lumpur" }),
    );
    await executeExport({ kind: "export", format: "xlsx", rows: { kind: "current-page" } }, context({ writers: [spy] }));
    expect(seen).toEqual([
      { values: "formatted", formulas: "keep", timeZone: "Asia/Kuala_Lumpur" },
      { values: "raw", formulas: "values", timeZone: "UTC" },
    ]);
    expect(documents.at(0)?.columns.map((column) => column.id)).toContain("secret");
    expect(documents.at(1)?.columns.map((column) => column.id)).not.toContain("secret");
  });
});

describe("executeExport: everything matching (answer 38)", () => {
  it("asks the consumer's server export, with the query, the exclusions and only the permitted columns", async () => {
    const requests: ServerExportRequest<Query>[] = [];
    const serverExport: ServerExport<Query, Invoice> = (request) => {
      requests.push(request);
      return Promise.resolve({ kind: "rows", rows: INVOICES });
    };
    const target = context({ serverExport });
    const outcome = await executeExport(
      { kind: "export", format: "json", rows: { kind: "all-matching", excludedIds: ["INV-2"] }, fileName: "all" },
      target,
    );
    expect(outcome.ok && outcome.rowCount).toBe(3);
    expect(requests).toEqual([
      {
        format: "json",
        query: { search: "acme" },
        excludedIds: ["INV-2"],
        columnIds: ["id", "customer", "amount", "paid", "issuedAt"],
        values: "raw",
        formulas: "values",
        fileName: "all",
        signal: undefined,
      },
    ]);
    // The server sent every field; only the permitted columns are written.
    expect(JSON.stringify(savedJson(target.sink))).not.toContain("s1");
  });

  it("saves a file the server wrote, under a safe name, without a writer", async () => {
    const file: ExportFile = { name: "../report", mediaType: "text/csv", bytes: new Uint8Array([1, 2, 3]) };
    const target = context({ writers: [], serverExport: () => Promise.resolve({ kind: "file", file }) });
    expect(await executeExport({ kind: "export", format: "csv", rows: { kind: "all-matching" } }, target)).toEqual({
      ok: true,
      fileName: "report.csv",
      mediaType: "text/csv",
      byteLength: 3,
      rowCount: null,
      warnings: [],
    });
    const unnamed = context({ serverExport: () => Promise.resolve({ kind: "file", file: { ...file, name: "" } }) });
    await executeExport({ kind: "export", format: "json", rows: { kind: "all-matching" }, fileName: "mine" }, unnamed);
    expect(unnamed.sink.files.at(0)?.name).toBe("mine.json");
  });

  it("reports what is missing or failed as values", async () => {
    const allMatching: ExportCommandInput = { kind: "export", format: "json", rows: { kind: "all-matching" } };
    expect(await executeExport(allMatching, context())).toEqual({
      ok: false,
      error: expect.objectContaining({ code: "server-export-missing" }),
    });
    expect(
      await executeExport(
        allMatching,
        context({ writers: [], serverExport: () => Promise.resolve({ kind: "rows", rows: INVOICES }) }),
      ),
    ).toEqual({ ok: false, error: expect.objectContaining({ code: "writer-missing" }) });
    expect(await executeExport(allMatching, context({ serverExport: () => Promise.reject(new Error("503")) }))).toEqual({
      ok: false,
      error: { code: "server-export-failed", message: "503" },
    });
    expect(
      await executeExport(
        allMatching,
        context({ columns: [], serverExport: () => Promise.resolve({ kind: "rows", rows: INVOICES }) }),
      ),
    ).toEqual({ ok: false, error: expect.objectContaining({ code: "no-columns" }) });
  });
});

describe("executeExport: failures and cancellation", () => {
  it("refuses an invalid command and a missing writer", async () => {
    const untrusted: ExportCommandInput = JSON.parse('{ "kind": "export", "format": "docx" }');
    expect(await executeExport(untrusted, context())).toEqual({
      ok: false,
      error: expect.objectContaining({ code: "invalid-command" }),
    });
    expect(await executeExport({ kind: "export", format: "pdf", rows: { kind: "current-page" } }, context())).toEqual({
      ok: false,
      error: expect.objectContaining({ code: "writer-missing" }),
    });
    expect(
      await executeExport({ kind: "export", format: "json", rows: { kind: "current-page" } }, context({ columns: [] })),
    ).toEqual({
      ok: false,
      error: expect.objectContaining({ code: "no-columns" }),
    });
  });

  it("turns a writer's or a sink's error into a value", async () => {
    const broken: TableExportWriter = { ...jsonExportWriter(), write: () => Promise.reject(new Error("disk full")) };
    expect(
      await executeExport({ kind: "export", format: "json", rows: { kind: "current-page" } }, context({ writers: [broken] })),
    ).toEqual({
      ok: false,
      error: { code: "export-failed", message: "disk full" },
    });
    const target = context();
    const failingSink: FileSink = { save: () => Promise.reject("blocked") };
    expect(
      await executeExport({ kind: "export", format: "json", rows: { kind: "current-page" } }, { ...target, sink: failingSink }),
    ).toEqual({
      ok: false,
      error: { code: "export-failed", message: "blocked" },
    });
  });

  it("reports a cancelled export as cancelled, before, during or after the work", async () => {
    const cancelled = { ok: false, error: expect.objectContaining({ code: "cancelled" }) };
    const before = new AbortController();
    before.abort();
    const command: ExportCommandInput = { kind: "export", format: "json", rows: { kind: "current-page" } };
    expect(await executeExport(command, context({ signal: before.signal }))).toEqual(cancelled);

    const during = new AbortController();
    const aborting: TableExportWriter = {
      ...jsonExportWriter(),
      write: () => {
        during.abort();
        return Promise.resolve({ bytes: new Uint8Array(), warnings: [] });
      },
    };
    expect(await executeExport(command, context({ writers: [aborting], signal: during.signal }))).toEqual(cancelled);

    const failing = new AbortController();
    const throwing: TableExportWriter = {
      ...jsonExportWriter(),
      write: () => {
        failing.abort();
        return Promise.reject(new Error("aborted"));
      },
    };
    expect(await executeExport(command, context({ writers: [throwing], signal: failing.signal }))).toEqual(cancelled);

    const server = new AbortController();
    const serverExport: ServerExport<Query, Invoice> = () => {
      server.abort();
      return Promise.reject(new Error("aborted"));
    };
    expect(
      await executeExport(
        { kind: "export", format: "json", rows: { kind: "all-matching" } },
        context({ serverExport, signal: server.signal }),
      ),
    ).toEqual(cancelled);
  });
});
