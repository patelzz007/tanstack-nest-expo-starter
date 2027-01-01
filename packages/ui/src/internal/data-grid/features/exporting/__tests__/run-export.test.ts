import type { GridQuery } from "@repo/contracts";
import { csvExportWriter, type PivotExportMatrix, type ServerExportRequest, type TableExportWriter } from "@repo/ui-kit-logic";
import { describe, expect, it, vi } from "vite-plus/test";

import type { ExportChoices } from "../export-plan";
import { DEFAULT_EXPORT_WRITER_LOADERS, type ExportWriterLoaders } from "../export-writers";
import { runDataTableExport } from "../run-export";
import { allMatching, memorySink, selectionOf, textOf, type Todo, todoSource } from "./export-fixtures";

const CSV: ExportChoices = { format: "csv", rows: "current-page", columns: "visible", values: "formatted" };

/** Loaders whose CSV loader is `csv`. */
function loadersWith(csv: ExportWriterLoaders["csv"]): ExportWriterLoaders {
  return { ...DEFAULT_EXPORT_WRITER_LOADERS, csv };
}

describe("runDataTableExport", () => {
  it("writes the page's shown columns as the table shows them", async () => {
    const sink = memorySink();
    const outcome = await runDataTableExport({
      choices: CSV,
      source: todoSource(null),
      serverExport: undefined,
      loaders: DEFAULT_EXPORT_WRITER_LOADERS,
      sink,
      signal: new AbortController().signal,
    });
    expect(outcome).toMatchObject({ ok: true, fileName: "Todos.csv", rowCount: 2, warnings: [] });
    expect(textOf(sink.files.at(0))).toBe("Title,Points\r\nBuy milk,1 pt\r\nWalk the dog,2 pt");
  });

  it("writes the page as an outline when the grid says how deep each row sits", async () => {
    const sink = memorySink();
    await runDataTableExport({
      choices: { ...CSV, format: "json" },
      source: todoSource(null, { depthOf: (todo: Todo): number => (todo.id === "2" ? 1 : 0) }),
      serverExport: undefined,
      loaders: DEFAULT_EXPORT_WRITER_LOADERS,
      sink,
      signal: new AbortController().signal,
    });
    const parsed: { readonly rows: readonly { readonly id: string; readonly depth: number }[] } = JSON.parse(
      textOf(sink.files.at(0)),
    );
    expect(parsed.rows.map((row) => [row.id, row.depth])).toEqual([
      ["1", 0],
      ["2", 1],
    ]);
  });

  it("writes every permitted column, raw, of the selected rows", async () => {
    const sink = memorySink();
    await runDataTableExport({
      choices: { ...CSV, rows: "selected", columns: "all-permitted", values: "raw" },
      source: todoSource(selectionOf(["3"])),
      serverExport: undefined,
      loaders: DEFAULT_EXPORT_WRITER_LOADERS,
      sink,
      signal: new AbortController().signal,
    });
    expect(textOf(sink.files.at(0))).toBe("Title,Points,Owner\r\nFile taxes,8,Ana");
  });

  it("exports the pivot on screen instead of the records when the grid shows one", async () => {
    const sink = memorySink();
    const pivot = {
      title: "By owner",
      rowHeaders: ["Owner"],
      columns: [{ id: "points", path: ["Points"] }],
      valueType: "number",
      rows: [
        { kind: "data", id: "ana", labels: ["Ana"], values: [9] },
        { kind: "data", id: "ben", labels: ["Ben"], values: [2] },
      ],
    } satisfies PivotExportMatrix;
    await runDataTableExport({
      choices: CSV,
      source: todoSource(null, { pivot }),
      serverExport: undefined,
      loaders: DEFAULT_EXPORT_WRITER_LOADERS,
      sink,
      signal: new AbortController().signal,
    });
    expect(textOf(sink.files.at(0))).toBe("Owner,Points\r\nAna,9\r\nBen,2");
  });

  it("says when the format's writer cannot be loaded, and saves nothing", async () => {
    const sink = memorySink();
    const run = (loader: ExportWriterLoaders["csv"]) =>
      runDataTableExport({
        choices: CSV,
        source: todoSource(null),
        serverExport: undefined,
        loaders: loadersWith(loader),
        sink,
        signal: new AbortController().signal,
      });
    expect(await run((): Promise<TableExportWriter> => Promise.reject(new Error("offline")))).toEqual({
      ok: false,
      error: { code: "writer-unavailable", message: "offline" },
    });
    expect(await run((): Promise<TableExportWriter> => Promise.reject("chunk"))).toEqual({
      ok: false,
      error: { code: "writer-unavailable", message: "chunk" },
    });
    expect(sink.files).toEqual([]);
  });

  it("asks the server for every matching row with only the permitted column ids, without loading a writer", async () => {
    const sink = memorySink();
    const csv = vi.fn((): Promise<TableExportWriter> => Promise.resolve(csvExportWriter()));
    const requests: ServerExportRequest<GridQuery>[] = [];
    const outcome = await runDataTableExport<Todo>({
      choices: { ...CSV, rows: "selected", columns: "all-permitted" },
      source: todoSource(allMatching(["2"], 40)),
      serverExport: (request) => {
        requests.push(request);
        const file = { name: "server.csv", mediaType: "text/csv", bytes: new TextEncoder().encode("a") };
        return Promise.resolve({ kind: "file", file });
      },
      loaders: loadersWith(csv),
      sink,
      signal: new AbortController().signal,
    });
    expect(outcome).toMatchObject({ ok: true, fileName: "server.csv" });
    expect(csv).not.toHaveBeenCalled();
    expect(requests.map((request) => [request.excludedIds, request.columnIds, request.values])).toEqual([
      [["2"], ["title", "points", "owner"], "formatted"],
    ]);
    expect(requests.at(0)?.query).toEqual(todoSource(null).query);
  });

  it("says when every matching row is asked for without a server export", async () => {
    const outcome = await runDataTableExport({
      choices: { ...CSV, rows: "all-matching" },
      source: todoSource(null),
      serverExport: undefined,
      loaders: DEFAULT_EXPORT_WRITER_LOADERS,
      sink: memorySink(),
      signal: new AbortController().signal,
    });
    expect(outcome).toMatchObject({ ok: false, error: { code: "server-export-missing" } });
  });

  it("stops when cancelled", async () => {
    const controller = new AbortController();
    controller.abort();
    const sink = memorySink();
    const outcome = await runDataTableExport({
      choices: CSV,
      source: todoSource(null),
      serverExport: undefined,
      loaders: DEFAULT_EXPORT_WRITER_LOADERS,
      sink,
      signal: controller.signal,
    });
    expect(outcome).toMatchObject({ ok: false, error: { code: "cancelled" } });
    expect(sink.files).toEqual([]);
  });
});
