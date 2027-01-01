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
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";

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
function pick(name: string): void {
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
    const { container } = render(<Example />, { wrapper: UiKitTestProviders });

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTable2Example", () => {
  it("searches every column, after a pause in typing", async () => {
    const user = userEvent.setup();
    render(<DataTable2Example />, { wrapper: UiKitTestProviders });
    expect(rowIds()).toEqual(FIRST_PAGE_IDS);

    await user.type(screen.getByRole("searchbox", { name: "Search rows" }), "Raj");

    await waitFor(() => expect(rowIds()).toEqual(["s-10", "s-11", "s-18"]));
  });

  it("narrows to one status, and to any of several types", async () => {
    const user = userEvent.setup();
    render(<DataTable2Example />, { wrapper: UiKitTestProviders });

    act(() => fireEvent.click(screen.getByRole("combobox", { name: /Status/u })));
    pick("Done");
    await user.click(screen.getByRole("button", { name: "Section type" }));
    await user.click(screen.getByRole("button", { name: "Legal" }));

    expect(rowIds()).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Financial" }));
    expect(rowIds()).toEqual(["s-20"]);
  });
});

describe("DataTable3Example", () => {
  it("views, duplicates and deletes a row from its menu", async () => {
    const user = userEvent.setup();
    render(<DataTable3Example />, { wrapper: UiKitTestProviders });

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
    render(<DataTable3Example />, { wrapper: UiKitTestProviders });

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
    render(<DataTable4Example />, { wrapper: UiKitTestProviders });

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
    render(<DataTable5Example />, { wrapper: UiKitTestProviders });
    expect(screen.getByRole("region", { name: "Proposal sections" })).toBeTruthy();

    await user.click(screen.getByRole("checkbox", { name: "Select row Cover page" }));
    expect(screen.getByRole("checkbox", { name: "Select row Cover page" }).getAttribute("aria-checked")).toBe("true");
    act(() => fireEvent.click(screen.getByRole("combobox", { name: /Status/u })));
    pick("In Process");
    expect(rowIds()).toEqual(["s-1", "s-5", "s-6", "s-7", "s-13"]);
  });
});

describe("DataTable12Example", () => {
  it("opens sorted by target, largest first, four to a page, and sorts by another header", async () => {
    const user = userEvent.setup();
    render(<DataTable12Example />, { wrapper: UiKitTestProviders });
    expect(rowIds()).toEqual(["s-17", "s-10", "s-2", "s-4"]);

    await user.click(screen.getByRole("button", { name: /Limit/u }));
    expect(rowIds()).toEqual(["s-14", "s-13", "s-12", "s-11"]);
  });

  it("pages to the next four", async () => {
    const user = userEvent.setup();
    render(<DataTable12Example />, { wrapper: UiKitTestProviders });

    await user.click(screen.getByRole("button", { name: /next/iu }));
    expect(rowIds()).toEqual(["s-8", "s-15", "s-12", "s-6"]);
  });
});

describe("DataTable30Example", () => {
  it("opens soonest first, and narrows to a range of due days", async () => {
    // The calendar opens on the month of "now": mid-November 2026, among the sample's due days.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.UTC(2026, 10, 15) });
    const user = userEvent.setup();
    render(<DataTable30Example />, { wrapper: UiKitTestProviders });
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
    expect(rowIds()).toEqual(["s-2", "s-3", "s-4"]);
  });
});

describe("the do and don't examples", () => {
  it("do 1 says what is missing and offers the next step", async () => {
    const user = userEvent.setup();
    render(<DataTableDo1Example />, { wrapper: UiKitTestProviders });

    expect(screen.getByText("No sections yet")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Add section" }));
  });

  it("don't 1 keeps the stock message", () => {
    render(<DataTableDont1Example />, { wrapper: UiKitTestProviders });

    expect(screen.getByText("No rows")).toBeTruthy();
  });

  it("do 2 shows two columns and don't 2 every field", () => {
    const { unmount } = render(<DataTableDo2Example />, { wrapper: UiKitTestProviders });
    expect(screen.getAllByRole("columnheader")).toHaveLength(2);
    unmount();

    render(<DataTableDont2Example />, { wrapper: UiKitTestProviders });
    expect(screen.getAllByRole("columnheader")).toHaveLength(6);
  });
});
