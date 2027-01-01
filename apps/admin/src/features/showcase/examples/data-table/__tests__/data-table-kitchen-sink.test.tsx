import { matchGridRows, type GridRecordTarget } from "@repo/ui-kit-logic";
// @vitest-environment jsdom
// The record-keeping examples on the new DataTable: a draft with row marks (26), domain wording (27), choices saved in
// the browser (28) and every everyday feature at once (29). Each does its jobs as a reader would, passes an axe scan
// and logs nothing.
import type { GridBulkActionCommand, GridRowDeleteCommand } from "@repo/ui/components/data-table";
import { toastMessage } from "@repo/ui/components/toast";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import {
  addSection,
  applyRowCommand,
  DataTable26Example,
  duplicateSection as duplicateDraftSection,
  editSection,
  hasUntitled,
  markOf,
  SAVED_DRAFT,
  saveDraft,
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
  applyBulkAction,
  DataTable29Example,
  KITCHEN_SINK_GRID_ID,
  duplicateSection,
  targetIds,
  SECTION_FIELDS,
} from "@/features/showcase/examples/data-table/data-table-29";
import { DOCUMENT_SECTIONS } from "@/features/showcase/examples/data-table/data-table-sample";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { catchDownloads } from "./data-table-downloads";
import { ExamplesApiProviders, renderWithRows } from "./data-table-examples-api";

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
  it("marks an edit unsaved, waits for a title before saving, and Discard puts the saved rows back", () => {
    render(<DataTable26Example />, { wrapper: ExamplesApiProviders });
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
    expect(screen.getByDisplayValue("Cover page")).toBeTruthy();
  });

  it("adds a section filled in above the table, and refuses one without a title", async () => {
    render(<DataTable26Example />, { wrapper: ExamplesApiProviders });

    fireEvent.click(screen.getByRole("button", { name: "Add section" }));
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    await settle();
    expect(bodyRows("Proposal sections")).toHaveLength(5);

    fireEvent.change(screen.getAllByRole("textbox", { name: "Title of the new section" }).at(0) ?? document.body, {
      target: { value: "Appendix" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Reviewer of the new section" }), { target: { value: "Ada" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    await settle();

    expect(bodyRows("Proposal sections")).toHaveLength(6);
    expect(screen.getByRole("textbox", { name: "Title of Appendix" })).toBeTruthy();
    expect(screen.getByText("1 unsaved change")).toBeTruthy();

    fireEvent.change(screen.getByRole("textbox", { name: "Title of Appendix" }), { target: { value: "" } });
    expect(screen.getByRole("textbox", { name: "Title of an untitled section" })).toBeTruthy();
  });

  it("duplicates, deletes and restores from the row menu, and Save drops the deleted rows", async () => {
    render(<DataTable26Example />, { wrapper: ExamplesApiProviders });

    await pickFromRowMenu("Actions for Design", "Duplicate");
    await settle();
    expect(screen.getByRole("textbox", { name: "Title of Design (copy)" })).toBeTruthy();

    await pickFromRowMenu("Actions for Cover page", "Delete");
    await settle();
    expect(screen.getByRole("textbox", { name: "Title of Cover page" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("Marked for deletion")).toBeTruthy();

    await pickFromRowMenu("Actions for Cover page", "Restore");
    await settle();
    expect(screen.getByRole("textbox", { name: "Title of Cover page" }).hasAttribute("disabled")).toBe(false);

    await pickFromRowMenu("Actions for Cover page", "Delete");
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByText("Everything is saved.")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Title of Cover page" })).toBeNull();
    expect(bodyRows("Proposal sections")).toHaveLength(5);
  });

  it("keeps the rules of the draft", () => {
    const added = addSection(SAVED_DRAFT);
    expect(added.sections.at(-1)?.id).toBe("new-1");
    expect(added.marks.get("new-1")).toBe("new");
    expect(toggleDeleted(added, "new-1").sections).toHaveLength(SAVED_DRAFT.sections.length);

    const edited = editSection(added, { rowId: "new-1", columnId: "header", value: "Appendix" });
    expect(edited.marks.get("new-1")).toBe("new");
    expect(hasUntitled(added)).toBe(true);
    expect(hasUntitled(edited)).toBe(false);
    expect(duplicateDraftSection(SAVED_DRAFT, "missing")).toBe(SAVED_DRAFT);

    const deleted = applyRowCommand(SAVED_DRAFT, deleteOf(["s-1"]));
    expect(applyRowCommand(deleted, deleteOf(["s-1"]))).toBe(deleted);
    expect(saveDraft(deleted).sections.map((section) => section.id)).not.toContain("s-1");
    expect(
      applyRowCommand(SAVED_DRAFT, {
        type: "row.restore",
        commandId: "c-2",
        target: { kind: "all-matching", queryKey: "q", filter: null, search: "", excludedRowIds: [], count: 5 },
      }),
    ).toBe(SAVED_DRAFT);
  });

  it("reads a row's mark from its data, and no mark from anything else", () => {
    expect(markOf({ mark: "dirty" })).toBe("dirty");
    expect(markOf("not a row")).toBeNull();
  });

  it("has no serious accessibility problem", async () => {
    const { container } = render(<DataTable26Example />, { wrapper: ExamplesApiProviders });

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
  it('matches the local rows for "Select all matching" by a filter tree, a search and a sort', () => {
    const matched = matchGridRows(
      DOCUMENT_SECTIONS,
      {
        filter: {
          kind: "group",
          combinator: "and",
          children: [
            { kind: "condition", field: "status", operator: "in", values: ["Done"] },
            { kind: "condition", field: "type", operator: "in", values: ["Narrative", "Technical content"] },
            { kind: "condition", field: "target", operator: "gte", value: 0 },
          ],
        },
        search: "sarah",
        sorting: [{ field: "limit", direction: "desc", nulls: "last" }],
      },
      SECTION_FIELDS,
    );

    expect(matched.ok && matched.value.map((section) => section.header)).toEqual([
      "Innovation and advantages",
      "Overview of the solution",
    ]);
  });

  it("views, duplicates and deletes from a row menu, and adds a section on top", async () => {
    const info = vi.spyOn(toastMessage, "info").mockImplementation((): string => "toast");
    render(<DataTable29Example />, { wrapper: ExamplesApiProviders });

    await pickFromRowMenu("Actions for Design", "View");
    expect(info).toHaveBeenCalledWith({ title: 'Viewing "Design"', description: "Section type: Narrative" });
    info.mockRestore();

    await pickFromRowMenu("Actions for Cover page", "Duplicate");
    await screen.findAllByRole("button", { name: "Actions for Cover page (copy)" });

    await pickFromRowMenu("Actions for Cover page (copy)", "Delete");
    await waitFor((): void => {
      expect(screen.queryByRole("button", { name: "Actions for Cover page (copy)" })).toBeNull();
    });

    fireEvent.click(screen.getByRole("button", { name: "Add section" }));
    expect(screen.getAllByRole("button", { name: "Actions for Untitled section" }).length).toBeGreaterThan(0);
  });

  it("marks the ticked sections done from the bulk bar", async () => {
    render(<DataTable29Example />, { wrapper: ExamplesApiProviders });

    fireEvent.click(screen.getAllByRole("checkbox", { name: "Select row Cover page" }).at(0) ?? document.body);
    fireEvent.click(screen.getByRole("button", { name: "Mark done" }));
    await settle();

    const cover = bodyRows("Proposal sections").at(0);
    expect(cover === undefined ? "" : within(cover).getAllByRole("cell").at(3)?.textContent).toBe("Done");
  });

  it("applies a bulk action to the ticked rows or to every matching row", () => {
    const done: GridBulkActionCommand = {
      type: "row.bulk-action",
      commandId: "c-1",
      actionId: "mark-done",
      target: {
        kind: "all-matching",
        queryKey: "q",
        filter: null,
        search: "Eddie",
        excludedRowIds: ["s-2"],
        count: 2,
      },
    };
    expect(applyBulkAction(DOCUMENT_SECTIONS, done).filter((section) => section.status === "Done")).toHaveLength(
      DOCUMENT_SECTIONS.filter((section) => section.status === "Done").length + 1,
    );
    expect(
      applyBulkAction(DOCUMENT_SECTIONS, { ...done, actionId: "delete", target: { kind: "rows", rowIds: ["s-1"] } }),
    ).toHaveLength(DOCUMENT_SECTIONS.length - 1);
    const unknownField: GridRecordTarget = {
      kind: "all-matching",
      queryKey: "q",
      filter: { kind: "group", combinator: "and", children: [{ kind: "condition", field: "nope", operator: "eq", value: 1 }] },
      search: "",
      excludedRowIds: [],
      count: null,
    };
    expect(targetIds(DOCUMENT_SECTIONS, unknownField).size).toBe(0);
    expect(duplicateSection(DOCUMENT_SECTIONS, "missing")).toBe(DOCUMENT_SECTIONS);
  });

  it("saves the arrangement as a named view, kept under the example's own grid id", async () => {
    const user = userEvent.setup();
    render(<DataTable29Example />, { wrapper: ExamplesApiProviders });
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

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
