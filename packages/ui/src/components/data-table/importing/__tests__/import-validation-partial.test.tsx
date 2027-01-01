// Spec §11.5: import with validation errors and partial import. A real XLSX workbook is read by the real parsers in an
// import worker (in this thread, with every message cloned as a real one is), mapped, validated with a Zod schema,
// checked for duplicates against itself and the records that exist, saved in part by a committer that refuses one more
// row, and the problems are downloaded as a CSV report.

import {
  buildWorkbook,
  type CommitBatch,
  type CommitOutcome,
  createTableDocument,
  type ExportFile,
  type ImportCommitter,
  type ImportField,
  importKey,
  type DocumentCell,
} from "@repo/ui-kit-logic";
import { DataTableImportDialog } from "@repo/ui/components/data-table/importing/data-table-import-dialog";
import {
  defaultImportParsers,
  installImportWorker,
  type ImportWorkerScope,
} from "@repo/ui/internal/data-grid/adapters/import/import-worker";
import type { WorkerRequest, WorkerResponse } from "@repo/ui/internal/data-grid/adapters/import/import-worker-protocol";
import { type ImportWorkerPort, workerImportParser } from "@repo/ui/internal/data-grid/adapters/import/worker-import-parser";
import { createExcelJsWorkbookWriter } from "@repo/ui/internal/data-grid/adapters/xlsx/exceljs-workbook";
import { resolveImportingOptions } from "@repo/ui/internal/data-grid/features/importing/importing-options";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

/** An import worker in this thread: every message is cloned (and its buffers moved) as a real worker's is. */
class MemoryWorker implements ImportWorkerPort {
  public terminated = false;
  private readonly listeners: ((event: MessageEvent<WorkerRequest>) => void)[] = [];
  private onMessage: (event: MessageEvent<WorkerResponse>) => void = (): void => undefined;

  /** A worker with the default parsers, ExcelJS included. */
  public constructor() {
    const scope: ImportWorkerScope = {
      listen: (listener: (event: MessageEvent<WorkerRequest>) => void): void => {
        this.listeners.push(listener);
      },
      reply: (message: WorkerResponse): void => {
        const data = structuredClone(message);
        queueMicrotask((): void => {
          if (!this.terminated) this.onMessage(new MessageEvent<WorkerResponse>("message", { data }));
        });
      },
    };
    installImportWorker(scope, defaultImportParsers());
  }

  /** Keeps the page's handler. */
  public listen(onMessage: (event: MessageEvent<WorkerResponse>) => void): void {
    this.onMessage = onMessage;
  }

  /** Delivers a request to the worker. */
  public postMessage(message: WorkerRequest, transfer: Transferable[]): void {
    const data = structuredClone(message, { transfer });
    queueMicrotask((): void => {
      for (const listener of this.listeners) listener(new MessageEvent<WorkerRequest>("message", { data }));
    });
  }

  /** Stops the worker. */
  public terminate(): void {
    this.terminated = true;
  }
}

const fields: readonly ImportField[] = [
  { id: "email", label: "Email", type: "text", required: true, aliases: ["e-mail"] },
  { id: "name", label: "Name", type: "text", required: true },
  { id: "age", label: "Age", type: "number" },
];
const schema = z.object({ email: z.email(), name: z.string().min(1), age: z.number().int().nonnegative().nullable() });
type Person = z.output<typeof schema>;

/** A text cell. */
function text(value: string): DocumentCell {
  return { value: { kind: "text", text: value }, text: value };
}

/** A number cell. */
function number(value: number): DocumentCell {
  return { value: { kind: "number", number: value }, text: String(value) };
}

/** An XLSX workbook of people, written by the same ExcelJS adapter the export uses. */
async function peopleWorkbook(rows: readonly (readonly DocumentCell[])[]): Promise<File> {
  const { document } = createTableDocument({
    title: "People",
    columns: [
      { id: "e", header: "E-mail", type: "text", widthHint: null, formulas: false },
      { id: "n", header: "Name", type: "text", widthHint: null, formulas: false },
      { id: "a", header: "Age", type: "number", widthHint: null, formulas: false },
    ],
    rows: rows.map((cells, index: number) => ({ kind: "data", id: String(index), depth: 0, cells: [...cells] })),
  });
  const { workbook } = buildWorkbook([{ document }], { values: "raw", formulas: "keep", timeZone: "UTC" });
  const bytes = await createExcelJsWorkbookWriter().write(workbook);
  return new File([new Uint8Array(bytes)], "people.xlsx", { type: "" });
}

describe("import with validation errors and partial import", () => {
  it("imports the valid rows of a workbook, lists every row it did not, and downloads them", async () => {
    const user = userEvent.setup();
    const workers: MemoryWorker[] = [];
    const batches: CommitBatch<Person>[] = [];
    const committer: ImportCommitter<Person> = {
      supportsAtomic: true,
      commit: (batch: CommitBatch<Person>): Promise<CommitOutcome> => {
        batches.push(batch);
        const refused = batch.records.filter((record) => record.record.email.endsWith("@blocked.io"));
        return Promise.resolve({
          kind: "committed",
          rejected: refused.map((record) => ({ sourceRow: record.sourceRow, message: "The server refused this person." })),
        });
      },
    };
    const files: ExportFile[] = [];
    const { config } = resolveImportingOptions<Person>({
      schema,
      fields,
      onImport: committer,
      keyFields: ["email"],
      existingKeys: () => new Set([importKey(["old@x.io"])]),
      parsers: [
        workerImportParser("xlsx", (): MemoryWorker => {
          const worker = new MemoryWorker();
          workers.push(worker);
          return worker;
        }),
      ],
      formats: ["xlsx"],
      timeZone: "UTC",
      sink: { save: (file: ExportFile): Promise<void> => Promise.resolve(void files.push(file)) },
    });
    render(<DataTableImportDialog config={config} />);

    const workbook = await peopleWorkbook([
      [text("ada@x.io"), text("Ada"), number(36)],
      [text("not an email"), text("Bob"), number(40)],
      [text("ada@x.io"), text("Ada again"), number(37)],
      [text("old@x.io"), text("Old"), number(70)],
      [text("eve@blocked.io"), text("Eve"), number(29)],
      [text("cy@x.io"), text("Cy"), number(-1)],
      [text("dee@x.io"), text("Dee"), number(51)],
    ]);
    await user.click(screen.getByRole("button", { name: "Import" }));
    const dialog = await screen.findByRole("dialog", { name: "Import records" });
    await user.upload(within(dialog).getByLabelText("File to import"), workbook);

    expect(await within(dialog).findByText("people.xlsx: 7 rows")).toBeInTheDocument();
    expect(workers.map((worker) => worker.terminated)).toEqual([true]);
    expect(within(dialog).getByLabelText(/^Email/)).toHaveTextContent("E-mail");
    expect(within(dialog).getByLabelText(/^Name/)).toHaveTextContent("Name");
    expect(within(dialog).getByLabelText("Age")).toHaveTextContent("Age");

    await user.click(within(dialog).getByRole("button", { name: "Import 7 rows" }));
    expect(await within(dialog).findByText(/Nothing was imported: 4 rows have problems/)).toBeInTheDocument();
    expect(batches).toEqual([]);

    await user.click(within(dialog).getByRole("button", { name: "Back to the columns" }));
    await user.click(within(dialog).getByRole("radio", { name: "Import the valid rows" }));
    await user.click(within(dialog).getByRole("button", { name: "Import 7 rows" }));
    expect(await within(dialog).findByText("Imported 2 records.")).toBeInTheDocument();
    expect(within(dialog).getByText("5 rows were not imported.")).toBeInTheDocument();
    expect(batches.flatMap((batch) => batch.records.map((record) => record.record.email))).toEqual([
      "ada@x.io",
      "eve@blocked.io",
      "dee@x.io",
    ]);
    const problems = within(dialog)
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(problems).toHaveLength(5);
    expect(problems).toContain("Row 3, Email: Invalid email address");
    expect(problems.join("\n")).toContain("The server refused this person.");

    await user.click(within(dialog).getByRole("button", { name: "Download the problems" }));
    await waitFor(() => expect(files).toHaveLength(1));
    const report = new TextDecoder().decode(files.at(0)?.bytes);
    expect(report.split(/\r?\n/u).filter((line: string) => line.length > 0)).toHaveLength(6);
    expect(report).toContain("not an email");
    expect(report).toContain("eve@blocked.io");
  });
});
