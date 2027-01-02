import type { GridQuery } from "@repo/contracts";
import { csvExportWriter, type ServerExportRequest, type TableExportWriter } from "@repo/ui-kit-logic";
import {
  DataTableExportMenu,
  type DataTableExportMenuProps,
} from "@repo/ui/components/data-table/exporting/data-table-export-menu";
import {
  allMatching,
  memorySink,
  selectionOf,
  textOf,
  type Todo,
  todoSource,
} from "@repo/ui/internal/data-grid/features/exporting/__tests__/export-fixtures";
import type { DataTableExportSource } from "@repo/ui/internal/data-grid/features/exporting/export-plan";
import {
  DEFAULT_EXPORT_WRITER_LOADERS,
  type ExportWriterLoaders,
} from "@repo/ui/internal/data-grid/features/exporting/export-writers";
import { DEFAULT_EXPORTING_LABELS } from "@repo/ui/internal/data-grid/features/exporting/exporting-labels";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";

afterEach(() => {
  vi.restoreAllMocks();
});

/** Renders the menu over `source` with the CSV and JSON formats and a sink that keeps the files. */
function renderMenu(source: DataTableExportSource<Todo>, overrides: Partial<DataTableExportMenuProps<Todo>> = {}) {
  const sink = memorySink();
  const announce = vi.fn();
  const readSource = vi.fn((): DataTableExportSource<Todo> => source);
  const rendered = render(
    <DataTableExportMenu<Todo>
      formats={["csv", "json"]}
      readSource={readSource}
      labels={DEFAULT_EXPORTING_LABELS}
      announce={announce}
      sink={sink}
      {...overrides}
    />,
  );
  return { ...rendered, sink, announce, readSource };
}

/** Opens the dialog for the format named `name` from the menu. */
async function openFromMenu(user: UserEvent, name: string): Promise<HTMLElement> {
  await user.click(screen.getByRole("button", { name: "Export" }));
  const menu = await screen.findByRole("menu");
  await user.click(within(menu).getByRole("menuitem", { name }));
  return screen.findByRole("dialog");
}

/** The names of a dialog's radios, each with whether it is checked and whether it is disabled. */
function radiosOf(dialog: HTMLElement, group: string): readonly string[] {
  return within(within(dialog).getByRole("radiogroup", { name: group }))
    .getAllByRole("radio")
    .map((radio: HTMLElement): string => {
      const name = radio.closest("div")?.querySelector("label")?.textContent ?? "";
      const state = `${radio.getAttribute("aria-checked") === "true" ? "on" : "off"}${radio.hasAttribute("data-disabled") ? " disabled" : ""}`;
      return `${name}: ${state}`;
    });
}

/** Loaders whose CSV writer comes when `release` is called. */
function heldCsv(): { readonly loaders: ExportWriterLoaders; readonly release: () => void } {
  let release = (): void => undefined;
  const held = new Promise<TableExportWriter>((resolve) => {
    release = (): void => resolve(csvExportWriter());
  });
  return { loaders: { ...DEFAULT_EXPORT_WRITER_LOADERS, csv: (): Promise<TableExportWriter> => held }, release: () => release() };
}

describe("DataTableExportMenu", () => {
  it("renders nothing without a format", () => {
    const { container } = renderMenu(todoSource(null), { formats: [] });
    expect(container.innerHTML).toBe("");
  });

  it("is a single button with one format", async () => {
    const user = userEvent.setup();
    renderMenu(todoSource(null), { formats: ["pdf"] });
    await user.click(screen.getByRole("button", { name: "Export as PDF" }));
    expect(await screen.findByRole("dialog", { name: "Export as PDF" })).toBeInTheDocument();
  });

  it("lists only the formats it is given, and reads the grid when a dialog opens", async () => {
    const user = userEvent.setup();
    const { readSource } = renderMenu(todoSource(null));
    await user.click(screen.getByRole("button", { name: "Export" }));
    const menu = await screen.findByRole("menu");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["CSV", "JSON"]);
    expect(readSource).not.toHaveBeenCalled();
    await user.click(within(menu).getByRole("menuitem", { name: "JSON" }));
    expect(await screen.findByRole("dialog", { name: "Export as JSON" })).toBeInTheDocument();
    expect(readSource).toHaveBeenCalledTimes(1);
  });

  it("offers the page and the selection, which is off with its reason while nothing is selected", async () => {
    const user = userEvent.setup();
    renderMenu(todoSource(selectionOf([])));
    const dialog = await openFromMenu(user, "CSV");
    expect(radiosOf(dialog, "Rows")).toEqual(["This page (2 rows): on", "Selected rows (0 rows): off disabled"]);
    const selected = within(dialog).getByRole("radio", { name: "Selected rows (0 rows)" });
    expect(selected).toHaveAccessibleDescription("Select rows in the table first.");
    expect(radiosOf(dialog, "Columns")).toEqual(["Shown columns (2): on", "Every column you may see (3): off"]);
    expect(radiosOf(dialog, "Values")).toEqual(["As shown: on", "Raw values: off"]);
  });

  it("offers every matching row only with a server export, and opens on a selection", async () => {
    const user = userEvent.setup();
    const serverExport = vi.fn();
    renderMenu(todoSource(selectionOf(["1"])), { serverExport });
    const dialog = await openFromMenu(user, "CSV");
    expect(radiosOf(dialog, "Rows")).toEqual([
      "This page (2 rows): off",
      "Selected rows (1 row): on",
      "Every matching row (40 rows): off",
    ]);
  });

  it("says a selection of everything matching needs a server export", async () => {
    const user = userEvent.setup();
    renderMenu(todoSource(allMatching([], 40)));
    const dialog = await openFromMenu(user, "CSV");
    expect(within(dialog).getByRole("radio", { name: "Selected rows (40 rows)" })).toHaveAccessibleDescription(
      "Every matching row is selected; this table cannot export them.",
    );
  });

  it("leaves out the column choice when every permitted column is shown", async () => {
    const user = userEvent.setup();
    const source = todoSource(null);
    renderMenu({ ...source, columns: source.columns.slice(0, 2) });
    const dialog = await openFromMenu(user, "CSV");
    expect(within(dialog).queryByRole("radiogroup", { name: "Columns" })).toBeNull();
  });

  it("exports the page as shown, says so and closes", async () => {
    const user = userEvent.setup();
    const { sink, announce } = renderMenu(todoSource(null));
    const dialog = await openFromMenu(user, "CSV");
    await user.click(within(dialog).getByRole("button", { name: "Export" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(textOf(sink.files.at(0))).toBe("Title,Points\r\nBuy milk,1 pt\r\nWalk the dog,2 pt");
    expect(announce).toHaveBeenCalledWith("Saved Todos.csv with 2 rows.");
  });

  it("exports the chosen rows, columns and values", async () => {
    const user = userEvent.setup();
    const { sink } = renderMenu(todoSource(selectionOf(["3"])));
    const dialog = await openFromMenu(user, "CSV");
    await user.click(within(dialog).getByRole("radio", { name: "This page (2 rows)" }));
    await user.click(within(dialog).getByRole("radio", { name: "Selected rows (1 row)" }));
    await user.click(within(dialog).getByRole("radio", { name: "Every column you may see (3)" }));
    await user.click(within(dialog).getByRole("radio", { name: "Raw values" }));
    await user.click(within(dialog).getByRole("button", { name: "Export" }));
    await waitFor(() => expect(sink.files).toHaveLength(1));
    expect(textOf(sink.files.at(0))).toBe("Title,Points,Owner\r\nFile taxes,8,Ana");
  });

  it("lists what the export had to change before it closes", async () => {
    const user = userEvent.setup();
    const { sink, announce } = renderMenu(todoSource(selectionOf(["3", "99"])));
    const dialog = await openFromMenu(user, "CSV");
    await user.click(within(dialog).getByRole("button", { name: "Export" }));
    expect(await within(dialog).findByText("Saved Todos.csv with 1 row.")).toBeInTheDocument();
    expect(within(dialog).getByText("Some things were changed to fit the file:")).toBeInTheDocument();
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(1);
    expect(sink.files).toHaveLength(1);
    expect(announce).not.toHaveBeenCalled();
    await user.click(within(dialog).getAllByRole("button", { name: "Close" }).at(-1) ?? dialog);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("asks the server for every matching row with only the permitted columns", async () => {
    const user = userEvent.setup();
    const requests: ServerExportRequest<GridQuery>[] = [];
    const { sink } = renderMenu(todoSource(null), {
      serverExport: (request) => {
        requests.push(request);
        const file = { name: "all.csv", mediaType: "text/csv", bytes: new TextEncoder().encode("x") };
        return Promise.resolve({ kind: "file", file });
      },
    });
    const dialog = await openFromMenu(user, "CSV");
    await user.click(within(dialog).getByRole("radio", { name: "Every matching row (40 rows)" }));
    await user.click(within(dialog).getByRole("button", { name: "Export" }));
    await waitFor(() => expect(sink.files.map((file) => file.name)).toEqual(["all.csv"]));
    expect(requests.map((request) => request.columnIds)).toEqual([["title", "points"]]);
  });

  it("shows a failure with every choice kept, and tries again", async () => {
    const user = userEvent.setup();
    let fail = true;
    const csv = (): Promise<TableExportWriter> =>
      fail ? Promise.reject(new Error("The network is down.")) : Promise.resolve(csvExportWriter());
    const { sink } = renderMenu(todoSource(null), { loaders: { ...DEFAULT_EXPORT_WRITER_LOADERS, csv } });
    const dialog = await openFromMenu(user, "CSV");
    await user.click(within(dialog).getByRole("radio", { name: "Raw values" }));
    await user.click(within(dialog).getByRole("button", { name: "Export" }));
    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent("The file could not be exported.The network is down.");
    expect(radiosOf(dialog, "Values")).toEqual(["As shown: off", "Raw values: on"]);
    fail = false;
    await user.click(within(dialog).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(sink.files).toHaveLength(1));
  });

  it("says it is working, with every choice off, and stops", async () => {
    const user = userEvent.setup();
    const { loaders, release } = heldCsv();
    const { sink } = renderMenu(todoSource(null), { loaders });
    const dialog = await openFromMenu(user, "CSV");
    await user.click(within(dialog).getByRole("button", { name: "Export" }));
    expect(within(dialog).getByRole("status")).toHaveTextContent("Preparing the file…");
    expect(radiosOf(dialog, "Values")).toEqual(["As shown: on disabled", "Raw values: off disabled"]);
    await user.click(within(dialog).getByRole("button", { name: "Stop" }));
    await act(async () => {
      release();
      await Promise.resolve();
    });
    expect(await within(dialog).findByText("The export was stopped. Nothing was saved.")).toBeInTheDocument();
    expect(sink.files).toEqual([]);
    expect(within(dialog).getByRole("button", { name: "Export" })).toBeEnabled();
  });

  it("stops an export when the dialog is closed, and opens afresh next time", async () => {
    const user = userEvent.setup();
    const { loaders, release } = heldCsv();
    const { sink, announce } = renderMenu(todoSource(null), { loaders });
    const dialog = await openFromMenu(user, "CSV");
    await user.click(within(dialog).getByRole("radio", { name: "Raw values" }));
    await user.click(within(dialog).getByRole("button", { name: "Export" }));
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await act(async () => {
      release();
      await Promise.resolve();
    });
    expect(sink.files).toEqual([]);
    expect(announce).not.toHaveBeenCalled();
    const again = await openFromMenu(user, "CSV");
    expect(radiosOf(again, "Values")).toEqual(["As shown: on", "Raw values: off"]);
  });

  it("closes with Escape", async () => {
    const user = userEvent.setup();
    renderMenu(todoSource(null));
    await openFromMenu(user, "CSV");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(screen.getByRole("button", { name: "Export" })).toHaveFocus());
  });

  it("downloads in the browser when no sink is given", async () => {
    const user = userEvent.setup();
    const createObjectURL = vi.fn((): string => "blob:export");
    Object.defineProperty(URL, "createObjectURL", { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: vi.fn(), configurable: true });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(
      <DataTableExportMenu<Todo>
        formats={["csv"]}
        readSource={(): DataTableExportSource<Todo> => todoSource(null)}
        labels={DEFAULT_EXPORTING_LABELS}
        announce={vi.fn()}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Export as CSV" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Export" }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
  });

  it("has no serious accessibility problem, closed or open", async () => {
    const user = userEvent.setup();
    const { container } = renderMenu(todoSource(selectionOf([])), { serverExport: vi.fn() });
    expect(await accessibilityViolations(container)).toEqual([]);
    const dialog = await openFromMenu(user, "CSV");
    expect(await accessibilityViolations(dialog)).toEqual([]);
  });

  it("renders on the server and hydrates without a mismatch", () => {
    const tree = (
      <DataTableExportMenu<Todo>
        formats={["csv", "xlsx"]}
        readSource={(): DataTableExportSource<Todo> => todoSource(null)}
        labels={DEFAULT_EXPORTING_LABELS}
        announce={vi.fn()}
        sink={memorySink()}
      />
    );
    const html = renderToString(tree);
    expect(html).toContain("Export");
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    const onRecoverableError = vi.fn();
    const consoleError = vi.spyOn(console, "error");
    let root: Root | undefined;
    act(() => {
      root = hydrateRoot(container, tree, { onRecoverableError });
    });
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Export" })).toBeInTheDocument();
    act(() => {
      root?.unmount();
    });
    container.remove();
  });
});
