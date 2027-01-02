// @vitest-environment jsdom
// The record-keeping examples on the new DataTable: a draft with row marks (26), domain wording (27), choices saved in
// the browser (28) and every everyday feature at once (29). Each does its jobs as a reader would, passes an axe scan
// and logs nothing.
import type { GridBulkActionCommand, GridQueryPort, GridRowDeleteCommand } from "@repo/ui/components/data-table";
import { toastMessage } from "@repo/ui/components/toast";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import {
  addSection,
  applyRowCommand,
  DataTable26Example,
  DRAFTS_DATASET,
  draftedPage,
  draftPorts,
  draftWrites,
  editSection,
  hasUntitled,
  markOf,
  SAVED_DRAFT,
  toggleDeleted,
} from "@/features/showcase/examples/data-table/data-table-26";
import {
  DataTable27Example,
  SECTION_DOWNLOAD_LABELS,
  SECTION_PAGER_LABELS,
  sectionsCount,
} from "@/features/showcase/examples/data-table/data-table-27";
import { DataTable28Example, SECTIONS_VIEWS_GRID_ID } from "@/features/showcase/examples/data-table/data-table-28";
import {
  DataTable29Example,
  KITCHEN_SINK_DATASET,
  KITCHEN_SINK_GRID_ID,
} from "@/features/showcase/examples/data-table/data-table-29";
import { useRowChanges } from "@/features/showcase/examples/data-table/data-table-extra-shared";
import { type DocumentSection, useSectionsSource } from "@/features/showcase/examples/data-table/data-table-sample";
import { sectionBulkPort } from "@/features/showcase/examples/data-table/data-table-section-writes";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { liveExamplesApi } from "../../../../../../test/showcase/live-showcase-api";
import { catchDownloads } from "./data-table-downloads";
import { ExamplesApiProviders, renderWithRows, STORED_SECTIONS, tableSettled } from "./data-table-examples-api";

installJsdomUiShims();

let consoleError: MockInstance<typeof console.error>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error").mockImplementation((): void => undefined);
  window.localStorage.clear();
});

afterEach((): void => {
  cleanup();
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

/** The body rows of the table named `name` (a table, or a grid when it takes the grid keys). */
function bodyRows(name: string): readonly HTMLElement[] {
  const body = document.querySelector<HTMLElement>(`table[aria-label="${name}"] tbody`);
  return body === null ? [] : within(body).queryAllByRole("row");
}

/** Opens the row menu named `menu` (in the table, not the phone cards) and picks `item`. */
async function pickFromRowMenu(menu: string, item: string): Promise<void> {
  const trigger = screen.getAllByRole("button", { name: menu }).at(0);
  if (trigger === undefined) throw new Error(`no menu ${menu}`);
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole("menuitem", { name: item }));
}

/** Lets the command ports' promises settle. */
async function settle(): Promise<void> {
  await act(async (): Promise<void> => {
    await new Promise((resolve): void => {
      setTimeout(resolve, 0);
    });
  });
}

/** The example's table (not its phone cards). */
function tableNamed(): HTMLElement {
  const table = document.querySelector<HTMLElement>(`table[aria-label="Proposal sections"]`);
  if (table === null) throw new Error("no table");
  return table;
}

/** A delete command on some rows. */
function deleteOf(rowIds: readonly string[]): GridRowDeleteCommand {
  return { type: "row.delete", commandId: "c-1", target: { kind: "rows", rowIds }, mode: "soft" };
}

describe("DataTable26Example: a draft with row marks", () => {
  it("marks an edit unsaved, waits for a title before saving, and Discard puts the saved rows back", async () => {
    render(<DataTable26Example />, { wrapper: liveExamplesApi().Providers });
    await tableSettled();
    expect(screen.getByText("Everything is saved.")).toBeTruthy();
    const title = screen.getByRole("textbox", { name: "Title of Cover page" });

    fireEvent.change(title, { target: { value: "" } });
    expect(screen.getByText("Give every section a title to save.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save" }).hasAttribute("disabled")).toBe(true);

    fireEvent.change(title, { target: { value: "Cover letter" } });
    expect(screen.getByText("1 unsaved change")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Title of Cover page" })).toBe(title);

    fireEvent.change(screen.getByRole("textbox", { name: "Reviewer of Design" }), { target: { value: "Ada" } });
    expect(screen.getByText("2 unsaved changes")).toBeTruthy();

    fireEvent.click(screen.getAllByRole("button", { name: "Discard" }).at(0) ?? document.body);
    expect(screen.getByText("Everything is saved.")).toBeTruthy();
    await waitFor(() => expect(screen.getByDisplayValue("Cover page")).toBeTruthy());
  });

  it("adds a section filled in above the table, and refuses one without a title", async () => {
    render(<DataTable26Example />, { wrapper: liveExamplesApi().Providers });
    await tableSettled();

    fireEvent.click(screen.getByRole("button", { name: "Add section" }));
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    await settle();
    expect(bodyRows("Proposal sections")).toHaveLength(5);

    fireEvent.change(screen.getAllByRole("textbox", { name: "Title of the new section" }).at(0) ?? document.body, {
      target: { value: "Appendix" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Reviewer of the new section" }), { target: { value: "Ada" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(bodyRows("Proposal sections")).toHaveLength(6));

    expect(screen.getByRole("textbox", { name: "Title of Appendix" })).toBeTruthy();
    expect(screen.getByText("1 unsaved change")).toBeTruthy();

    fireEvent.change(screen.getByRole("textbox", { name: "Title of Appendix" }), { target: { value: "" } });
    expect(await screen.findByRole("textbox", { name: "Title of an untitled section" })).toBeTruthy();
  });

  it("duplicates, deletes and restores from the row menu, and Save sends the draft to the API", async () => {
    const api = liveExamplesApi();
    render(<DataTable26Example />, { wrapper: api.Providers });
    await tableSettled();

    await pickFromRowMenu("Actions for Design", "Duplicate");
    expect(await screen.findByRole("textbox", { name: "Title of Design (copy)" })).toBeTruthy();

    await pickFromRowMenu("Actions for Cover page", "Delete");
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Title of Cover page" }).hasAttribute("disabled")).toBe(true));
    expect(screen.getByText("Marked for deletion")).toBeTruthy();

    await pickFromRowMenu("Actions for Cover page", "Restore");
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Title of Cover page" }).hasAttribute("disabled")).toBe(false),
    );

    fireEvent.change(screen.getByRole("textbox", { name: "Reviewer of Design" }), { target: { value: "Ada" } });
    await pickFromRowMenu("Actions for Cover page", "Delete");
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(screen.getByText("Everything is saved.")).toBeTruthy());
    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Title of Cover page" })).toBeNull());
    expect(bodyRows("Proposal sections")).toHaveLength(5);
    const stored = api.rows(DRAFTS_DATASET);
    expect(stored.map((row) => row["header"])).toEqual([
      "Table of contents",
      "Executive summary",
      "Technical approach",
      "Design",
      "Design (copy)",
    ]);
    expect(stored.find((row) => row["header"] === "Design")?.["reviewer"]).toBe("Ada");
  });

  it.each([
    ["a conflict", { remove: (): "CONFLICT" => "CONFLICT" }],
    ["a refusal", { add: (): "VALIDATION_FAILED" => "VALIDATION_FAILED" }],
  ])("says why a save met %s, and keeps the draft", async (_name, answers) => {
    const api = liveExamplesApi(answers);
    render(<DataTable26Example />, { wrapper: api.Providers });
    await tableSettled();

    await pickFromRowMenu("Actions for Cover page", "Delete");
    await pickFromRowMenu("Actions for Design", "Duplicate");
    await screen.findByRole("textbox", { name: "Title of Design (copy)" });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText(/^Not saved: /u)).toBeTruthy();
    expect(screen.getByText("Marked for deletion")).toBeTruthy();
  });

  it("keeps the rules of the draft", () => {
    const added = addSection(SAVED_DRAFT);
    expect(added.added.at(-1)?.id).toBe("new-1");
    expect(added.marks.get("new-1")).toBe("new");
    expect(toggleDeleted(added, "new-1").added).toHaveLength(0);

    const edited = editSection(added, { rowId: "new-1", columnId: "header", value: "Appendix" });
    expect(edited.marks.get("new-1")).toBe("new");
    expect(hasUntitled(added)).toBe(true);
    expect(hasUntitled(edited)).toBe(false);
    expect(applyRowCommand(SAVED_DRAFT, { ...deleteOf(["missing"]), type: "row.duplicate" })).toBe(SAVED_DRAFT);

    const copied = applyRowCommand(added, { ...deleteOf(["new-1"]), type: "row.duplicate" });
    expect(copied.added.map((section) => section.id)).toEqual(["new-1", "new-2"]);
    expect(editSection(copied, { rowId: "new-2", columnId: "header", value: "X" }).added.map(({ header }) => header)).toEqual([
      "",
      "X",
    ]);
    const typed = editSection(editSection(SAVED_DRAFT, { rowId: "s-1", columnId: "header", value: "Cover letter" }), {
      rowId: "s-1",
      columnId: "reviewer",
      value: "Ada",
    });
    const deleted = applyRowCommand(typed, deleteOf(["s-1"]));
    expect(applyRowCommand(deleted, deleteOf(["s-1"]))).toBe(deleted);
    expect(draftWrites(deleted)).toEqual([{ kind: "remove", datasetId: DRAFTS_DATASET, rowId: "s-1", version: null }]);
    const restored = toggleDeleted(deleted, "s-1");
    expect(restored.marks.get("s-1")).toBe("dirty");
    expect(draftWrites(restored)).toEqual([
      { datasetId: DRAFTS_DATASET, rowId: "s-1", changes: { header: "Cover letter", reviewer: "Ada" }, version: null },
    ]);
    expect(toggleDeleted(applyRowCommand(SAVED_DRAFT, deleteOf(["s-2"])), "s-2").marks.size).toBe(0);
    expect(draftWrites(edited)).toEqual([
      {
        kind: "add",
        datasetId: DRAFTS_DATASET,
        values: { header: "Appendix", type: "Narrative", status: "In Process", target: 0, limit: 0, reviewer: "" },
        draftId: "new-1",
      },
    ]);
    expect(
      applyRowCommand(SAVED_DRAFT, {
        type: "row.restore",
        commandId: "c-2",
        target: { kind: "all-matching", queryKey: "q", filter: null, search: "", excludedRowIds: [], count: 5 },
      }),
    ).toBe(SAVED_DRAFT);
  });

  it("shows the API's rows with the draft on them, then the added sections, counted", () => {
    const page = { rows: STORED_SECTIONS.slice(0, 1), total: 5, nextCursor: null };
    const draft = addSection(editSection(SAVED_DRAFT, { rowId: "s-1", columnId: "header", value: "Cover letter" }));

    expect(draftedPage(page, draft).rows.map(({ id, header, name, mark }) => [id, header, name, mark])).toEqual([
      ["s-1", "Cover letter", "Cover page", "dirty"],
      ["new-1", "", "", "new"],
    ]);
    expect(draftedPage(page, draft).total).toBe(6);
    expect(draftedPage({ ...page, total: null }, draft).total).toBeNull();
  });

  it("refuses a duplicate of a section the API cannot read", async () => {
    const down: GridQueryPort<DocumentSection> = {
      capabilities: { sorting: true, filtering: true, search: true, grouping: false, totals: true },
      load: () => Promise.resolve({ ok: false, error: { code: "unavailable", message: "down" } }),
    };
    const ports = draftPorts((): void => undefined, down);

    expect(await ports.rows.execute({ ...deleteOf(["s-1"]), type: "row.duplicate" }, {})).toMatchObject({
      kind: "rejected",
      reason: "down",
    });
  });

  it("reads a row's mark from its data, and no mark from anything else", () => {
    expect(markOf({ mark: "dirty" })).toBe("dirty");
    expect(markOf("not a row")).toBeNull();
  });

  it("has no serious accessibility problem", async () => {
    const { container } = render(<DataTable26Example />, { wrapper: ExamplesApiProviders });
    await tableSettled();

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTable27Example: its own wording", () => {
  it("words the search, the pager, the columns menu and the no-match state", async () => {
    await renderWithRows(<DataTable27Example />);

    expect(screen.getByPlaceholderText("Find a section or a reviewer")).toBeTruthy();
    expect(await screen.findByText("Sections 1 to 5 of 20")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Fields/u })).toBeTruthy();

    fireEvent.change(screen.getByRole("searchbox", { name: "Search sections" }), { target: { value: "zzz" } });
    expect(await screen.findByText("No section matches. Try another word, or show every status.")).toBeTruthy();
  });

  it("counts sections in words and says many when a server does not count", () => {
    expect(sectionsCount(1)).toBe("1 section");
    expect(sectionsCount(3)).toBe("3 sections");
    expect(SECTION_PAGER_LABELS.range?.(1, 5, null)).toBe("Sections 1 to 5 of many");
    expect(SECTION_DOWNLOAD_LABELS.title?.("xlsx")).toBe("Download the sections as XLSX");
  });

  it("downloads the page as proposal-sections.csv from its Download menu, in its own words", async () => {
    const files = catchDownloads();
    const user = userEvent.setup();
    await renderWithRows(<DataTable27Example />);

    await user.click(screen.getByRole("button", { name: "Download" }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "CSV" }));
    const dialog = await screen.findByRole("dialog", { name: "Download the sections as CSV" });
    expect(within(dialog).getByRole("radio", { name: "This page (5 sections)" })).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Download" }));

    await waitFor(() => expect(files).toHaveLength(1));
    expect(files.at(0)?.name).toBe("proposal-sections.csv");
    expect((await files.at(0)?.text())?.split("\r\n")).toHaveLength(6);
  });

  it("has no serious accessibility problem", async () => {
    const { container } = await renderWithRows(<DataTable27Example />);

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTable28Example: named views kept in the browser", () => {
  /** Picks `item` from the View menu. */
  async function fromViewMenu(user: ReturnType<typeof userEvent.setup>, item: string | RegExp): Promise<void> {
    await user.click(screen.getByRole("button", { name: /^View/u }));
    const menu = await screen.findByRole("menu");
    await waitFor(() => expect(within(menu).queryByRole("menuitem", { name: item })).not.toBeNull());
    await user.click(within(menu).getByRole("menuitem", { name: item }));
  }

  it("saves a sort as a view, opens with it as the default, and keeps it under its own grid id", async () => {
    const user = userEvent.setup();
    const first = await renderWithRows(<DataTable28Example />);
    fireEvent.click(within(screen.getByRole("columnheader", { name: /Section/u })).getByRole("button", { name: /^Section/u }));
    await fromViewMenu(user, "Save as a new view…");
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Name"), "By title");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("button", { name: /^View: By title/u })).toBeTruthy();
    await fromViewMenu(user, /open the table with/iu);
    const keys = Object.keys(window.localStorage);
    expect(keys.some((key): boolean => key.includes(SECTIONS_VIEWS_GRID_ID))).toBe(true);
    first.unmount();

    render(<DataTable28Example />, { wrapper: ExamplesApiProviders });
    await waitFor((): void => {
      expect(screen.getByRole("columnheader", { name: /Section/u }).getAttribute("aria-sort")).toBe("ascending");
    });
  });

  it("has no serious accessibility problem", async () => {
    const { container } = await renderWithRows(<DataTable28Example />);

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTable29Example: everything at once", () => {
  it("views a row, duplicates it right after itself and deletes it through the API, and adds a section at the top", async () => {
    const info = vi.spyOn(toastMessage, "info").mockImplementation((): string => "toast");
    const api = liveExamplesApi();
    render(<DataTable29Example />, { wrapper: api.Providers });
    await tableSettled();

    await pickFromRowMenu("Actions for Design", "View");
    expect(info).toHaveBeenCalledWith({ title: 'Viewing "Design"', description: "Section type: Narrative" });
    info.mockRestore();

    await pickFromRowMenu("Actions for Cover page", "Duplicate");
    await waitFor(() => expect(api.rows(KITCHEN_SINK_DATASET).at(1)).toMatchObject({ id: "s-21", header: "Cover page (copy)" }));
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("button", { name: /^Actions for / })
          .at(1)
          ?.getAttribute("aria-label"),
      ).toBe("Actions for Cover page (copy)"),
    );

    await pickFromRowMenu("Actions for Cover page", "Delete");
    await waitFor((): void => {
      expect(screen.queryByRole("button", { name: "Actions for Cover page" })).toBeNull();
    });

    fireEvent.click(screen.getByRole("button", { name: "Add section" }));
    await waitFor(() => expect(api.rows(KITCHEN_SINK_DATASET).at(0)).toMatchObject({ id: "s-22", header: "Untitled section" }));
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("button", { name: /^Actions for / })
          .at(0)
          ?.getAttribute("aria-label"),
      ).toBe("Actions for Untitled section"),
    );
    expect(api.rows(KITCHEN_SINK_DATASET).map((row) => row["id"])).not.toContain("s-1");
  });

  it("marks the ticked sections done from the bulk bar, through the API", async () => {
    const api = liveExamplesApi();
    render(<DataTable29Example />, { wrapper: api.Providers });
    await tableSettled();

    fireEvent.click(screen.getAllByRole("checkbox", { name: "Select row Cover page" }).at(0) ?? document.body);
    fireEvent.click(screen.getByRole("button", { name: "Mark done" }));
    await waitFor(() => {
      const cover = bodyRows("Proposal sections").at(0);
      expect(cover === undefined ? "" : within(cover).getAllByRole("cell").at(3)?.textContent).toBe("Done");
    });
    expect(api.rows(KITCHEN_SINK_DATASET).at(0)?.["status"]).toBe("Done");
  });

  it("deletes every matching section but the unticked ones, as the API finds them", async () => {
    const api = liveExamplesApi();
    const { result } = renderHook(
      () => sectionBulkPort(KITCHEN_SINK_DATASET, useSectionsSource(KITCHEN_SINK_DATASET), useRowChanges()),
      { wrapper: api.Providers },
    );
    const bulk = result.current;
    const command: GridBulkActionCommand = {
      type: "row.bulk-action",
      commandId: "c-1",
      actionId: "delete",
      target: { kind: "all-matching", queryKey: "q", filter: null, search: "Eddie", excludedRowIds: ["s-2"], count: 2 },
    };

    expect(await bulk.execute(command, {})).toEqual({ kind: "applied", commandId: "c-1" });
    expect(api.rows(KITCHEN_SINK_DATASET).map((row) => row["id"])).not.toContain("s-1");
    expect(api.rows(KITCHEN_SINK_DATASET)).toHaveLength(18);
  });

  it("saves the arrangement as a named view, kept under the example's own grid id", async () => {
    const user = userEvent.setup();
    render(<DataTable29Example />, { wrapper: ExamplesApiProviders });
    await tableSettled();
    await user.click(screen.getByRole("button", { name: /^View/u }));
    await user.click(await within(await screen.findByRole("menu")).findByRole("menuitem", { name: "Save as a new view…" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Name"), "Mine");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("button", { name: /^View: Mine/u })).toBeTruthy();
    expect(Object.keys(window.localStorage).some((key): boolean => key.includes(KITCHEN_SINK_GRID_ID))).toBe(true);
  });

  it("exports the ticked sections as proposal-sections.json", async () => {
    const files = catchDownloads();
    const user = userEvent.setup();
    render(<DataTable29Example />, { wrapper: ExamplesApiProviders });
    await tableSettled();
    await user.click(within(tableNamed()).getByRole("checkbox", { name: "Select row Cover page" }));

    await user.click(screen.getByRole("button", { name: "Export" }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).getAllByRole("menuitem")).toHaveLength(4);
    await user.click(within(menu).getByRole("menuitem", { name: "JSON" }));
    const dialog = await screen.findByRole("dialog", { name: "Export as JSON" });
    await user.click(within(dialog).getByRole("radio", { name: "Selected rows (1 row)" }));
    await user.click(within(dialog).getByRole("button", { name: "Export" }));

    await waitFor(() => expect(files).toHaveLength(1));
    expect(files.at(0)?.name).toBe("proposal-sections.json");
    expect(await files.at(0)?.text()).toContain("Cover page");
    expect(await files.at(0)?.text()).not.toContain("Table of contents");
  });

  it("has no serious accessibility problem", async () => {
    const { container } = render(<DataTable29Example />, { wrapper: ExamplesApiProviders });
    await tableSettled();

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
