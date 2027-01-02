// What the tests of the examples that export, import and filter through the kit's wiring features share: a file sink
// that keeps what it is given in place of the browser's download, the text and rows of a saved CSV, and the steps a
// person takes through the Export menu and dialog and the filter builder.
import type { ExportFile, FileSink } from "@repo/ui-kit-logic";
import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { expect } from "vite-plus/test";

/** A file sink that keeps every file it is given, in order. */
export interface MemoryExportSink extends FileSink {
  readonly files: ExportFile[];
}

/** A sink that keeps the files an export saves, so a test reads them instead of the browser downloading them. */
export function memoryExportSink(): MemoryExportSink {
  const files: ExportFile[] = [];
  return {
    files,
    save: (file: ExportFile): Promise<void> => {
      files.push(file);
      return Promise.resolve();
    },
  };
}

/** The text of a saved file, without the byte order mark a CSV starts with. */
export function exportedText(file: ExportFile | undefined): string {
  return new TextDecoder().decode(file?.bytes).replace(/^\uFEFF/u, "");
}

/** The lines of a saved CSV: its header, then one per row. */
export function csvLines(file: ExportFile | undefined): string[] {
  return exportedText(file)
    .split("\r\n")
    .filter((line: string): boolean => line.length > 0);
}

/**
 * Opens the export dialog of `format` ("CSV", "Excel (XLSX)", "PDF"): the one button when the table offers one format,
 * else its entry in the Export menu.
 */
export async function openExport(user: UserEvent, format: string): Promise<HTMLElement> {
  const single = screen.queryByRole("button", { name: `Export as ${format}` });
  if (single === null) {
    await user.click(screen.getByRole("button", { name: "Export" }));
    await user.click(await screen.findByRole("menuitem", { name: format }));
  } else {
    await user.click(single);
  }
  return screen.findByRole("dialog", { name: `Export as ${format}` });
}

/**
 * Exports `format` with the rows picked (the page when left out) and waits until the sink holds one more file, then
 * answers the words the table announces, or the dialog shows when the export had to change something ("Saved
 * campaigns.csv with 10 rows."); `null` where nothing says it, as in the analytics view, which has no announcer.
 */
export async function exportFile(
  user: UserEvent,
  sink: MemoryExportSink,
  format: string,
  rows?: RegExp,
): Promise<{ readonly file: ExportFile | undefined; readonly message: string | null }> {
  const before = sink.files.length;
  const dialog = await openExport(user, format);
  if (rows !== undefined) await user.click(within(dialog).getByRole("radio", { name: rows }));
  await user.click(within(dialog).getByRole("button", { name: "Export" }));
  await waitFor((): void => expect(sink.files).toHaveLength(before + 1), { timeout: 8000 });
  const saved = screen.queryByText(/^Saved /u);
  return { file: sink.files.at(before), message: saved === null ? null : saved.textContent };
}

/** One condition as a person sets it in the filter builder. */
export interface BuilderCondition {
  /** The column's name, as the Column list shows it ("Orders"). */
  readonly column: string;
  /** The condition's words, as the Condition list shows them ("is at least", "is any of"). */
  readonly operator: string;
  /** What is typed into a text or number value. */
  readonly value?: string;
  /** The choices ticked, by their labels, for "is any of" on an enum column. */
  readonly ticks?: readonly string[];
  /** The choice of a yes-or-no column, as the Value list shows it. */
  readonly answer?: "Yes" | "No";
}

/** Adds one condition in the filter builder and applies it. */
export async function addBuilderCondition(user: UserEvent, condition: BuilderCondition): Promise<void> {
  await user.click(screen.getByRole("button", { name: /^Filter/u }));
  const dialog = await screen.findByRole("dialog", { name: "Filter rows" });
  await user.click(within(dialog).getByRole("button", { name: "Add condition" }));
  await user.click(within(dialog).getByRole("combobox", { name: "Column" }));
  await user.click(await screen.findByRole("option", { name: condition.column }));
  await user.click(within(dialog).getByRole("combobox", { name: "Condition" }));
  await user.click(await screen.findByRole("option", { name: condition.operator }));
  if (condition.value !== undefined) await user.type(within(dialog).getByRole("textbox", { name: "Value" }), condition.value);
  if (condition.answer !== undefined) {
    await user.click(within(dialog).getByRole("combobox", { name: "Value" }));
    await user.click(await screen.findByRole("option", { name: condition.answer }));
  }
  for (const tick of condition.ticks ?? []) {
    await user.click(within(dialog).getByRole("checkbox", { name: tick }));
  }
  await user.click(within(dialog).getByRole("button", { name: "Apply" }));
}

/** Saves the table's arrangement as a new view named `name`, from the Views menu. */
export async function saveViewAs(user: UserEvent, name: string): Promise<void> {
  await user.click(screen.getByRole("button", { name: /^View/u }));
  const menu = await screen.findByRole("menu");
  await user.click(await within(menu).findByRole("menuitem", { name: "Save as a new view…" }));
  const dialog = await screen.findByRole("dialog", { name: "Save as a new view" });
  await user.type(within(dialog).getByLabelText("Name"), name);
  await user.click(within(dialog).getByRole("button", { name: "Save" }));
  await screen.findByRole("button", { name: new RegExp(`^View: ${name}`, "u") });
}

/** Shows the saved view named `name`, from the Views menu. */
export async function chooseView(user: UserEvent, name: string): Promise<void> {
  await user.click(screen.getByRole("button", { name: /^View/u }));
  const menu = await screen.findByRole("menu");
  await user.click(await within(menu).findByRole("menuitemradio", { name: new RegExp(`^${name}`, "u") }));
}
