// @vitest-environment jsdom
// The Basics and Acting-on-rows examples on the new DataTable: each draws the sample, answers one interaction per
// feature it turns on, passes an axe scan and logs nothing.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import { DataTable2Example } from "@/features/showcase/examples/data-table/data-table-2";
import { DataTable3Example, publishSection, withDuplicate } from "@/features/showcase/examples/data-table/data-table-3";
import { applyBulkAction, DataTable4Example, targetIds } from "@/features/showcase/examples/data-table/data-table-4";
import { DataTable5Example } from "@/features/showcase/examples/data-table/data-table-5";
import { DataTable12Example } from "@/features/showcase/examples/data-table/data-table-12";
import { DataTable30Example } from "@/features/showcase/examples/data-table/data-table-30";
import { DataTableDo1Example } from "@/features/showcase/examples/data-table/data-table-do-1";
import { DataTableDo2Example } from "@/features/showcase/examples/data-table/data-table-do-2";
import { DataTableDont1Example } from "@/features/showcase/examples/data-table/data-table-dont-1";
import { DataTableDont2Example } from "@/features/showcase/examples/data-table/data-table-dont-2";
import { DOCUMENT_SECTIONS, type DocumentSection } from "@/features/showcase/examples/data-table/data-table-sample";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { catchDownloads } from "./data-table-downloads";
import { ExamplesApiProviders, renderWithRows, STORED_SECTIONS, tableSettled } from "./data-table-examples-api";

installJsdomUiShims();

let consoleError: MockInstance<typeof console.error>;

beforeEach((): void => {
  consoleError = vi.spyOn(console, "error").mockImplementation((): void => undefined);
});

afterEach((): void => {
  cleanup();
  vi.useRealTimers();
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

/** The ids of the body rows on screen, in order. */
function rowIds(): readonly string[] {
  return screen.getAllByRole("row").flatMap((row): readonly string[] => {
    const id = row.getAttribute("data-row-id");
    return id === null ? [] : [id];
  });
}

/** The first five sections' ids. */
const FIRST_PAGE_IDS = DOCUMENT_SECTIONS.slice(0, 5).map((section): string => section.id);

/** A section of the sample, by id. */
function sectionById(id: string): DocumentSection {
  const found = DOCUMENT_SECTIONS.find((entry): boolean => entry.id === id);
  if (found === undefined) throw new Error(`no section ${id}`);
  return found;
}

/** Picks an option of an open Base UI select. */
function pick(name: string | RegExp): void {
  const option = screen.getByRole("option", { name });
  act((): void => {
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
  });
}

interface NamedExample {
  readonly name: string;
  readonly component: () => React.JSX.Element;
}

const EXAMPLES: readonly NamedExample[] = [
  { name: "2 search and filters", component: DataTable2Example },
  { name: "3 row actions", component: DataTable3Example },
  { name: "4 bulk selection", component: DataTable4Example },
  { name: "5 export", component: DataTable5Example },
  { name: "12 pagination and sorting", component: DataTable12Example },
  { name: "30 date-range filter", component: DataTable30Example },
  { name: "do 1", component: DataTableDo1Example },
  { name: "do 2", component: DataTableDo2Example },
  { name: "don't 1", component: DataTableDont1Example },
  { name: "don't 2", component: DataTableDont2Example },
];

describe("every basics example", () => {
  it.each(EXAMPLES)("$name has no serious accessibility problem", async ({ component: Example }) => {
    const { container } = render(<Example />, { wrapper: ExamplesApiProviders });
    await tableSettled();

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTable2Example", () => {
  it("searches every column, after a pause in typing", async () => {
    const user = userEvent.setup();
    await renderWithRows(<DataTable2Example />);
    expect(rowIds()).toEqual(FIRST_PAGE_IDS);

    await user.type(screen.getByRole("searchbox", { name: "Search rows" }), "Raj");

    await waitFor(() => expect(rowIds()).toEqual(["s-10", "s-11", "s-18"]));
  });

  it("narrows to one status, and to any of several types", async () => {
    const user = userEvent.setup();
    await renderWithRows(<DataTable2Example />);

    act(() => fireEvent.click(screen.getByRole("combobox", { name: /Status/u })));
    // Each option carries its count: "Done (4)".
    pick(/^Done \(\d+\)$/u);
    await user.click(screen.getByRole("button", { name: "Section type" }));
    await user.click(screen.getByRole("button", { name: /^Legal/u }));

    await waitFor(() => expect(rowIds()).toEqual([]));
    await user.click(screen.getByRole("button", { name: /^Financial/u }));
    await waitFor(() => expect(rowIds()).toEqual(["s-20"]));
  });

  it("counts each status among the rows the search and the type filter leave", async () => {
    const user = userEvent.setup();
    await renderWithRows(<DataTable2Example />);
    const statuses = async (): Promise<readonly string[]> => {
      act(() => fireEvent.click(screen.getByRole("combobox", { name: /Status/u })));
      const list = await screen.findByRole("listbox");
      const names = within(list)
        .getAllByRole("option")
        .map((option): string => option.textContent);
      await user.keyboard("{Escape}");
      return names;
    };
    const all = STORED_SECTIONS.length;
    const done = STORED_SECTIONS.filter((section): boolean => section.status === "Done").length;
    expect((await statuses()).slice(0, 2)).toEqual([`All (${String(all)})`, expect.stringMatching(/\(\d+\)$/u)]);
    expect(await statuses()).toContain(`Done (${String(done)})`);

    await user.click(screen.getByRole("button", { name: "Section type" }));
    await user.click(screen.getByRole("button", { name: /^Financial/u }));
    await user.keyboard("{Escape}");
    const financial = STORED_SECTIONS.filter((section): boolean => section.type === "Financial");
    expect(await statuses()).toContain(`All (${String(financial.length)})`);
  });
});

describe("DataTable3Example", () => {
  it("views, duplicates and deletes a row from its menu", async () => {
    const user = userEvent.setup();
    render(<DataTable3Example />, { wrapper: ExamplesApiProviders });

    await user.click(screen.getByRole("button", { name: "Actions for Cover page" }));
    await user.click(await screen.findByRole("menuitem", { name: "View" }));
    await user.click(screen.getByRole("button", { name: "Actions for Cover page" }));
    await user.click(await screen.findByRole("menuitem", { name: "Duplicate" }));
    expect(screen.getByText("Cover page (copy)")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Actions for Cover page (copy)" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    expect(screen.queryByText("Cover page (copy)")).toBeNull();
  });

  it("sends Publish to the port, and shows a refusal with Try again", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: (ms: number): void => void vi.advanceTimersByTime(ms) });
    render(<DataTable3Example />, { wrapper: ExamplesApiProviders });

    await user.click(screen.getByRole("button", { name: "Actions for Cover page" }));
    await user.click(await screen.findByRole("menuitem", { name: "Publish" }));
    expect(screen.getByRole("button", { name: "Actions for Cover page" }).getAttribute("aria-busy")).toBe("true");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    expect(screen.getByText(/Publish for Cover page was refused: "Cover page" is still in progress/u)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("publishes a finished section, and refuses one that was deleted", async () => {
    vi.useFakeTimers();
    const done = publishSection(sectionById("s-2"), "c-1");
    await vi.advanceTimersByTimeAsync(1000);
    expect(await done).toEqual({ kind: "applied", commandId: "c-1" });
    expect(await publishSection(undefined, "c-2")).toEqual({
      kind: "rejected",
      commandId: "c-2",
      reason: "The section was deleted",
      issues: [],
    });
  });

  it("puts a copy right under its row, and ignores an id it does not have", () => {
    const copied = withDuplicate(DOCUMENT_SECTIONS.slice(0, 2), "s-1");
    expect(copied.map((entry): string => entry.id)).toEqual(["s-1", "s-1-copy-2", "s-2"]);
    const sections = DOCUMENT_SECTIONS.slice(0, 2);
    expect(withDuplicate(sections, "gone")).toBe(sections);
  });
});

describe("DataTable4Example", () => {
  it("marks the ticked rows done, then deletes them", async () => {
    const user = userEvent.setup();
    render(<DataTable4Example />, { wrapper: ExamplesApiProviders });

    await user.click(screen.getByRole("checkbox", { name: "Select row Cover page" }));
    const bar = screen.getByRole("group", { name: "Bulk actions" });
    await user.click(within(bar).getByRole("button", { name: "Mark done" }));
    await waitFor(() => expect(screen.queryByRole("group", { name: "Bulk actions" })).toBeNull());
    const coverRow = screen.getAllByRole("row").find((row): boolean => row.getAttribute("data-row-id") === "s-1");
    expect(coverRow?.textContent).toContain("Done");

    await user.click(screen.getByRole("checkbox", { name: "Select row Design" }));
    await user.click(within(screen.getByRole("group", { name: "Bulk actions" })).getByRole("button", { name: "Delete" }));
    // A destructive action asks first, even on picked rows.
    const confirm = await screen.findByRole("alertdialog", { name: "Delete 1 row?" });
    await user.click(within(confirm).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(rowIds()).not.toContain("s-5"));
  });

  it("reaches the ticked ids, or every row but the unticked ones", () => {
    expect([...targetIds({ kind: "rows", rowIds: ["s-1"] }, DOCUMENT_SECTIONS)]).toEqual(["s-1"]);
    const all = targetIds(
      { kind: "all-matching", queryKey: "q", filter: null, search: "", excludedRowIds: ["s-1"], count: 1 },
      DOCUMENT_SECTIONS.slice(0, 2),
    );
    expect([...all]).toEqual(["s-2"]);
    expect(applyBulkAction(DOCUMENT_SECTIONS.slice(0, 2), "delete", all).map((entry): string => entry.id)).toEqual(["s-1"]);
  });
});

describe("DataTable5Example", () => {
  it("ticks rows and filters them, to choose what an export covers", async () => {
    const user = userEvent.setup();
    await renderWithRows(<DataTable5Example />);
    expect(screen.getByRole("region", { name: "Proposal sections" })).toBeTruthy();

    await user.click(screen.getByRole("checkbox", { name: "Select row Cover page" }));
    expect(screen.getByRole("checkbox", { name: "Select row Cover page" }).getAttribute("aria-checked")).toBe("true");
    act(() => fireEvent.click(screen.getByRole("combobox", { name: /Status/u })));
    pick("In Process");
    await waitFor(() => expect(rowIds()).toEqual(["s-1", "s-5", "s-6", "s-7", "s-13"]));
  });

  it("downloads the ticked sections as proposal-sections.csv, after counting them in the dialog", async () => {
    const files = catchDownloads();
    const user = userEvent.setup();
    await renderWithRows(<DataTable5Example />);
    await user.click(screen.getByRole("checkbox", { name: "Select row Cover page" }));
    await user.click(screen.getByRole("checkbox", { name: "Select row Table of contents" }));

    // From the keyboard: after the Publish test above ran on a fake clock, a click on this trigger opens nothing in jsdom.
    screen.getByRole("button", { name: "Export" }).focus();
    await user.keyboard("{Enter}");
    const menu = await screen.findByRole("menu");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item): string => item.textContent),
    ).toEqual(["CSV", "Excel (XLSX)", "JSON"]);
    await user.click(within(menu).getByRole("menuitem", { name: "CSV" }));
    const dialog = await screen.findByRole("dialog", { name: "Export as CSV" });
    expect(within(dialog).getByRole("radio", { name: "This page (5 rows)" })).toBeTruthy();
    await user.click(within(dialog).getByRole("radio", { name: "Selected rows (2 rows)" }));
    await user.click(within(dialog).getByRole("button", { name: "Export" }));

    await waitFor(() => expect(files).toHaveLength(1));
    expect(files.at(0)?.name).toBe("proposal-sections.csv");
    expect(files.at(0)?.type).toMatch(/^text\/csv/u);
    const lines = (await files.at(0)?.text())?.split("\r\n");
    expect(lines?.at(0)).toBe("Section,Type,Status,Target,Limit,Reviewer");
    expect(lines?.slice(1).map((line): string => line.split(",").at(0) ?? "")).toEqual(["Cover page", "Table of contents"]);
  });
});

describe("DataTable12Example", () => {
  it("opens sorted by target, largest first, four to a page, and sorts by another header", async () => {
    const user = userEvent.setup();
    await renderWithRows(<DataTable12Example />);
    expect(rowIds()).toEqual(["s-17", "s-10", "s-2", "s-4"]);

    await user.click(screen.getByRole("button", { name: /Limit/u }));
    await waitFor(() => expect(rowIds()).toEqual(["s-14", "s-13", "s-12", "s-11"]));
  });

  it("pages to the next four", async () => {
    const user = userEvent.setup();
    await renderWithRows(<DataTable12Example />);

    await user.click(screen.getByRole("button", { name: /next/iu }));
    await waitFor(() => expect(rowIds()).toEqual(["s-8", "s-15", "s-12", "s-6"]));
  });
});

describe("DataTable30Example", () => {
  it("opens soonest first, and narrows to a range of due days", async () => {
    // The calendar opens on the month of "now": mid-November 2026, among the sample's due days.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 10, 15) });
    const user = userEvent.setup();
    await renderWithRows(<DataTable30Example />);
    expect(rowIds().at(0)).toBe("s-1");
    expect(screen.getByText("1 Nov 2026")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: /Due date/u }));
    const day = (date: string): HTMLElement => {
      const button = document.querySelector<HTMLElement>(`button[data-day="${date}"]`);
      if (button === null) throw new Error(`no ${date}`);
      return button;
    };
    await user.click(day("2026-11-03"));
    await user.click(day("2026-11-07"));
    await waitFor(() => expect(rowIds()).toEqual(["s-2", "s-3", "s-4"]));
  });
});

describe("the do and don't examples", () => {
  it("do 1 says what is missing and offers the next step", async () => {
    const user = userEvent.setup();
    render(<DataTableDo1Example />, { wrapper: ExamplesApiProviders });

    expect(await screen.findByText("No sections yet")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Add section" }));
  });

  it("don't 1 keeps the stock message", async () => {
    render(<DataTableDont1Example />, { wrapper: ExamplesApiProviders });

    expect(await screen.findByText("No rows")).toBeTruthy();
  });

  it("do 2 shows two columns and don't 2 every field", async () => {
    const { unmount } = await renderWithRows(<DataTableDo2Example />);
    expect(screen.getAllByRole("columnheader")).toHaveLength(2);
    unmount();

    await renderWithRows(<DataTableDont2Example />);
    expect(screen.getAllByRole("columnheader")).toHaveLength(6);
  });
});
