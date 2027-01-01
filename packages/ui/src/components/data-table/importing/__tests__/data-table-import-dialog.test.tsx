import {
  type CommitBatch,
  type CommitOutcome,
  type ExportFile,
  type ImportCommitter,
  type ImportField,
  type ImportRecordParser,
  type ImportResult,
  jsonImportParser,
  textImportParser,
} from "@repo/ui-kit-logic";
import { DataTableImportDialog } from "@repo/ui/components/data-table/importing/data-table-import-dialog";
import { type ImportingOptions, resolveImportingOptions } from "@repo/ui/internal/data-grid/features/importing/importing-options";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";

import { accessibilityViolations } from "../../../../../test/axe";

const fields: readonly ImportField[] = [
  { id: "title", label: "Title", type: "text", required: true },
  { id: "done", label: "Done", type: "boolean" },
];
const schema = z.object({ title: z.string().min(1), done: z.boolean().nullable() });
type Todo = z.output<typeof schema>;

const GOOD_CSV = "Title,Done\nMilk,true\nBread,false\n";
const MIXED_CSV = "Title,Done\nMilk,true\n,false\nBread,maybe\n";

/** A CSV file the person picks. */
function csv(text: string, name = "todos.csv"): File {
  return new File([text], name, { type: "text/csv" });
}

/** A committer that saves every record, and remembers each batch. */
function savingCommitter(supportsAtomic = true): ImportCommitter<Todo> & { readonly batches: CommitBatch<Todo>[] } {
  const batches: CommitBatch<Todo>[] = [];
  return {
    supportsAtomic,
    batches,
    commit: (batch: CommitBatch<Todo>): Promise<CommitOutcome> => {
      batches.push(batch);
      return Promise.resolve({ kind: "committed", rejected: [] });
    },
  };
}

/** A sink that keeps the files. */
function memorySink(): { readonly files: ExportFile[]; save(file: ExportFile): Promise<void> } {
  const files: ExportFile[] = [];
  return { files, save: (file: ExportFile): Promise<void> => Promise.resolve(void files.push(file)) };
}

const PAGE_PARSERS: readonly ImportRecordParser[] = [textImportParser(), jsonImportParser()];

/** Renders the dialog over `overrides`. */
function renderDialog(
  overrides: Partial<ImportingOptions<Todo>> = {},
  onFinished?: (result: ImportResult<Todo>) => void,
): { readonly sink: ReturnType<typeof memorySink> } {
  const sink = memorySink();
  const { config } = resolveImportingOptions<Todo>({
    schema,
    fields,
    onImport: savingCommitter(),
    parsers: PAGE_PARSERS,
    timeZone: "UTC",
    sink,
    ...overrides,
  });
  render(<DataTableImportDialog config={config} {...(onFinished === undefined ? {} : { onFinished })} />);
  return { sink };
}

/** Opens the dialog and picks `file`, then waits for the columns step. */
async function openAndPick(user: ReturnType<typeof userEvent.setup>, file: File): Promise<HTMLElement> {
  await user.click(screen.getByRole("button", { name: "Import" }));
  const dialog = await screen.findByRole("dialog", { name: "Import records" });
  await user.upload(within(dialog).getByLabelText("File to import"), file);
  return dialog;
}

describe("DataTableImportDialog", () => {
  it("renders only its button on the server", () => {
    const { config } = resolveImportingOptions<Todo>({ schema, fields, onImport: savingCommitter() });
    const html = renderToString(<DataTableImportDialog config={config} />);
    expect(html).toContain("Import");
    expect(html).not.toContain("File to import");
  });

  it("says which files it takes, and has no serious accessibility problems on any step", async () => {
    const user = userEvent.setup();
    renderDialog({ limits: { maxRows: 1000 } });
    await user.click(screen.getByRole("button", { name: "Import" }));
    const dialog = await screen.findByRole("dialog", { name: "Import records" });
    const input = within(dialog).getByLabelText("File to import");
    expect(input).toHaveAttribute("accept", ".csv,.tsv,.txt,.xlsx,.json");
    expect(within(dialog).getByText("CSV, Excel (.xlsx), JSON files, up to 1,000 rows.")).toBeInTheDocument();
    expect(await accessibilityViolations(dialog)).toEqual([]);
    await user.upload(input, csv(GOOD_CSV));
    await within(dialog).findByText("todos.csv: 2 rows");
    expect(await accessibilityViolations(dialog)).toEqual([]);
  });

  it("shows the default row limit when the limits cannot be read", async () => {
    const user = userEvent.setup();
    renderDialog({ limits: { maxRows: -1 }, formats: ["json"] });
    await user.click(screen.getByRole("button", { name: "Import" }));
    expect(await screen.findByText("JSON files, up to 500,000 rows.")).toBeInTheDocument();
  });

  it("previews the file with inferred types, suggests the columns, and imports every row all or nothing", async () => {
    const user = userEvent.setup();
    const committer = savingCommitter();
    const onFinished = vi.fn();
    renderDialog({ onImport: committer }, onFinished);
    const dialog = await openAndPick(user, csv(GOOD_CSV));
    await within(dialog).findByText("todos.csv: 2 rows");
    const sample = within(dialog).getByRole("table");
    expect(
      within(sample)
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual(["Titletext", "Doneboolean"]);
    expect(within(sample).getByText("The first 2 of 2 rows")).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/^Title/)).toHaveTextContent("Title");
    expect(within(dialog).getByLabelText("Done")).toHaveTextContent("Done");
    expect(within(dialog).getByRole("radio", { name: "Import nothing" })).toBeChecked();
    await user.click(within(dialog).getByRole("button", { name: "Import 2 rows" }));
    expect(await within(dialog).findByText("Imported 2 records.")).toBeInTheDocument();
    expect(within(dialog).getByText("Imported 2 records.").closest("[tabindex='-1']")).toHaveFocus();
    expect(committer.batches.map((batch) => [batch.mode, batch.records.map((record) => record.record)])).toEqual([
      [
        "atomic",
        [
          { title: "Milk", done: true },
          { title: "Bread", done: false },
        ],
      ],
    ]);
    expect(onFinished).toHaveBeenCalledWith(expect.objectContaining({ kind: "committed", committed: 2 }));
    expect(within(dialog).queryByRole("button", { name: "Download the problems" })).toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "Choose another file" }));
    expect(within(dialog).getByLabelText("File to import")).toBeInTheDocument();
  });

  it("will not import while a required field has no column, and says why beside it", async () => {
    const user = userEvent.setup();
    renderDialog();
    const dialog = await openAndPick(user, csv(GOOD_CSV));
    const title = await within(dialog).findByLabelText(/^Title/);
    await user.click(title);
    await user.click(await screen.findByRole("option", { name: "Not imported" }));
    expect(title).toHaveAttribute("aria-invalid", "true");
    expect(title).toHaveAccessibleDescription('"Title" is required, but no column fills it.');
    expect(within(dialog).getByRole("button", { name: "Import 2 rows" })).toBeDisabled();
    await user.click(title);
    await user.click(await screen.findByRole("option", { name: "Done" }));
    expect(title).toHaveTextContent("Done");
    expect(within(dialog).getByRole("button", { name: "Import 2 rows" })).toBeEnabled();
  });

  it("refuses everything all or nothing when rows are invalid, then imports the valid rows and offers the problems", async () => {
    const user = userEvent.setup();
    const committer = savingCommitter();
    const { sink } = renderDialog({ onImport: committer });
    const dialog = await openAndPick(user, csv(MIXED_CSV));
    await user.click(await within(dialog).findByRole("button", { name: "Import 3 rows" }));
    expect(await within(dialog).findByText(/Nothing was imported: 2 rows have problems/)).toBeInTheDocument();
    expect(
      within(dialog)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toHaveLength(2);
    expect(committer.batches).toEqual([]);
    await user.click(within(dialog).getByRole("button", { name: "Back to the columns" }));
    await user.click(within(dialog).getByRole("radio", { name: "Import the valid rows" }));
    await user.click(within(dialog).getByRole("button", { name: "Import 3 rows" }));
    expect(await within(dialog).findByText("Imported 1 record.")).toBeInTheDocument();
    expect(within(dialog).getByText("2 rows were not imported.")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Download the problems" }));
    await waitFor(() => expect(sink.files).toHaveLength(1));
    const report = sink.files.at(0);
    expect(report?.name).toBe("Import errors.csv");
    expect(new TextDecoder().decode(report?.bytes)).toContain("Row,Field,Problem,Message,Title,Done");
    await user.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("lists the first problems and counts the rest", async () => {
    const user = userEvent.setup();
    renderDialog({ mode: "partial" });
    const rows = Array.from({ length: 25 }, (_value, index: number) => `Todo ${String(index)},maybe`).join("\n");
    const dialog = await openAndPick(user, csv(`Title,Done\n${rows}\n`));
    expect(await within(dialog).findByRole("radio", { name: "Import the valid rows" })).toBeChecked();
    await user.click(within(dialog).getByRole("radio", { name: "Import nothing" }));
    expect(within(dialog).getByRole("radio", { name: "Import nothing" })).toBeChecked();
    await user.click(within(dialog).getByRole("radio", { name: "Import the valid rows" }));
    await user.click(await within(dialog).findByRole("button", { name: "Import 25 rows" }));
    expect(await within(dialog).findByText("And 5 more in the report.")).toBeInTheDocument();
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(20);
  });

  it("stays on the choice when the picker is closed without a file", async () => {
    const user = userEvent.setup();
    renderDialog();
    await user.click(screen.getByRole("button", { name: "Import" }));
    const input = await screen.findByLabelText("File to import");
    fireEvent.change(input, { target: { files: { length: 0, item: (): null => null } } });
    expect(screen.getByLabelText("File to import")).toBeInTheDocument();
  });

  it("says why a file cannot be read and takes another", async () => {
    const user = userEvent.setup();
    renderDialog();
    const dialog = await openAndPick(user, csv("", "empty.csv"));
    expect(await within(dialog).findByText("The file is empty.")).toBeInTheDocument();
    expect(within(dialog).getByText("The file could not be read")).toBeInTheDocument();
    await user.upload(within(dialog).getByLabelText("File to import"), csv(GOOD_CSV));
    expect(await within(dialog).findByText("todos.csv: 2 rows")).toBeInTheDocument();
  });

  it("shows what it changed while reading a file", async () => {
    const user = userEvent.setup();
    renderDialog();
    const dialog = await openAndPick(user, new File([GOOD_CSV], "todos.json", { type: "application/json" }));
    expect(await within(dialog).findByText("Read with changes")).toBeInTheDocument();
  });

  it("cancels a slow read and drops its late answer", async () => {
    const user = userEvent.setup();
    let finish: () => void = () => undefined;
    const slow: ImportRecordParser = {
      kind: "text",
      parse: (source, context) =>
        new Promise((resolve) => {
          context.onProgress?.({ phase: "reading", done: 1, total: 4 });
          finish = (): void => void textImportParser().parse(source, context).then(resolve);
        }),
    };
    renderDialog({ parsers: [slow] });
    const dialog = await openAndPick(user, csv(GOOD_CSV));
    expect(within(dialog).getByText("Reading todos.csv")).toBeInTheDocument();
    expect(within(dialog).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "25");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await act(async () => {
      finish();
      await Promise.resolve();
    });
    expect(within(dialog).getByLabelText("File to import")).toBeInTheDocument();
    expect(within(dialog).queryByText("todos.csv: 2 rows")).toBeNull();
  });

  it("cancels a slow save, then retries a failed one until it saves", async () => {
    const user = userEvent.setup();
    const outcomes: ((outcome: CommitOutcome) => void)[] = [];
    const committer: ImportCommitter<Todo> = {
      supportsAtomic: true,
      commit: () => new Promise<CommitOutcome>((resolve) => void outcomes.push(resolve)),
    };
    renderDialog({ onImport: committer });
    const dialog = await openAndPick(user, csv(GOOD_CSV));
    await user.click(await within(dialog).findByRole("button", { name: "Import 2 rows" }));
    expect(await within(dialog).findByText("Saving the records: 0 of 2")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(within(dialog).getByText("The import was cancelled. Records already saved are kept.")).toBeInTheDocument();
    await act(async () => outcomes.at(0)?.({ kind: "committed", rejected: [] }));
    expect(within(dialog).queryByText(/Imported/)).toBeNull();

    await user.click(within(dialog).getByRole("button", { name: "Back to the columns" }));
    await user.click(within(dialog).getByRole("button", { name: "Import 2 rows" }));
    await waitFor(() => expect(outcomes).toHaveLength(2));
    await act(async () => outcomes.at(1)?.({ kind: "failed", message: "The server is busy", retryable: true }));
    expect(within(dialog).getByText("The records could not be saved")).toBeInTheDocument();
    expect(within(dialog).getByText("The server is busy")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(outcomes).toHaveLength(3));
    await act(async () => outcomes.at(2)?.({ kind: "committed", rejected: [] }));
    expect(within(dialog).getByText("Imported 2 records.")).toBeInTheDocument();
  });

  it("offers no retry when the save cannot succeed", async () => {
    const user = userEvent.setup();
    const committer: ImportCommitter<Todo> = {
      supportsAtomic: false,
      commit: () => Promise.resolve({ kind: "failed", message: "Forbidden", retryable: false }),
    };
    renderDialog({ onImport: committer });
    const dialog = await openAndPick(user, csv(GOOD_CSV));
    expect(await within(dialog).findByRole("radio", { name: "Import nothing" })).toHaveAttribute("aria-disabled", "true");
    expect(within(dialog).getByText("This list cannot save all or nothing.")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Import 2 rows" }));
    expect(await within(dialog).findByText("Forbidden")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("stops the work in progress when it is closed, and opens again on a fresh choice", async () => {
    const user = userEvent.setup();
    const committer: ImportCommitter<Todo> = { supportsAtomic: true, commit: () => new Promise<CommitOutcome>(() => undefined) };
    renderDialog({ onImport: committer });
    const dialog = await openAndPick(user, csv(GOOD_CSV));
    await user.click(await within(dialog).findByRole("button", { name: "Import 2 rows" }));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: "Import" }));
    expect(await screen.findByLabelText("File to import")).toBeInTheDocument();
  });
});
