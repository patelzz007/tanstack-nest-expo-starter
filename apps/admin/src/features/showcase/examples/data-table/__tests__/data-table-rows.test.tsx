// @vitest-environment jsdom
// The row-structure examples on the new DataTable: tree rows, a detail row, a sub-table, pinned rows and a side sheet.
// Each draws its rows, does its job when a reader uses its control, passes an axe scan and logs nothing.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import { DataTable21Example } from "@/features/showcase/examples/data-table/data-table-21";
import { DataTable22Example } from "@/features/showcase/examples/data-table/data-table-22";
import { DataTable23Example } from "@/features/showcase/examples/data-table/data-table-23";
import { DataTable24Example } from "@/features/showcase/examples/data-table/data-table-24";
import { DataTable33Example } from "@/features/showcase/examples/data-table/data-table-33";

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
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

/** Renders an example with the providers the app gives it. */
function show(Example: () => React.JSX.Element): ReturnType<typeof render> {
  return render(<Example />, { wrapper: UiKitTestProviders });
}

/** The ids of the body rows of the table named `name`, in display order. */
function rowIds(name: string): readonly string[] {
  const table = screen.getByRole("table", { name });
  return [...table.querySelectorAll<HTMLElement>("tbody tr[data-row-id]")].map((row) => row.dataset.rowId ?? "");
}

const EXAMPLES: readonly (readonly [string, () => React.JSX.Element])[] = [
  ["21 tree rows", DataTable21Example],
  ["22 detail row", DataTable22Example],
  ["23 sub-table", DataTable23Example],
  ["24 row pinning", DataTable24Example],
  ["33 side sheet", DataTable33Example],
];

describe.each(EXAMPLES)("example %s", (_name, Example) => {
  it("has no serious accessibility problem", async () => {
    const { container } = show(Example);

    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTable21Example", () => {
  it("opens every branch to start with, and closes them all from the toolbar", async () => {
    const user = userEvent.setup();
    show(DataTable21Example);

    expect(rowIds("Proposal outline")).toContain("approach-architecture-api");
    await user.click(screen.getByRole("button", { name: "Collapse all" }));

    await waitFor(() => expect(rowIds("Proposal outline")).toEqual(["front", "approach", "pricing"]));
  });

  it("opens one branch with its toggle", async () => {
    const user = userEvent.setup();
    show(DataTable21Example);

    await user.click(screen.getByRole("button", { name: "Collapse all" }));
    await user.click(screen.getByRole("button", { name: "Expand Front matter" }));

    await waitFor(() => expect(rowIds("Proposal outline")).toContain("front-summary"));
  });

  it("searches through every level, keeping the chapters above a match", async () => {
    show(DataTable21Example);

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "API" } });

    await waitFor(() =>
      expect(rowIds("Proposal outline")).toEqual(["approach", "approach-architecture", "approach-architecture-api"]),
    );
  });
});

describe("DataTable22Example", () => {
  it("opens a section's detail row with the fields that earn no column", async () => {
    const user = userEvent.setup();
    show(DataTable22Example);

    await user.click(screen.getByRole("button", { name: "Show details for Cover page" }));

    const details = await screen.findByRole("region", { name: "Details for Cover page" });
    expect(within(details).getByText("18 planned of 5 allowed")).toBeTruthy();
    expect(within(details).getByText("Over the limit by")).toBeTruthy();
  });

  it("says how many pages are to spare when a section is under its limit", async () => {
    const user = userEvent.setup();
    show(DataTable22Example);

    await user.click(screen.getByRole("button", { name: "Show details for Executive summary" }));

    const details = await screen.findByRole("region", { name: "Details for Executive summary" });
    expect(within(details).getByText("Pages to spare")).toBeTruthy();
  });
});

describe("DataTable23Example", () => {
  it("opens a section's revisions in a table of their own", async () => {
    const user = userEvent.setup();
    show(DataTable23Example);

    await user.click(screen.getByRole("button", { name: "Show details for Design" }));

    expect(await screen.findByRole("table", { name: "Revisions of Design" })).toBeTruthy();
    expect(rowIds("Revisions of Design")).toEqual(["s-5-r1", "s-5-r2", "s-5-r3"]);
  });
});

describe("DataTable24Example", () => {
  it("pins a row to the top, where it stays through a sort", async () => {
    const user = userEvent.setup();
    show(DataTable24Example);

    await user.click(screen.getByRole("button", { name: "Pin Financial projections" }));
    await user.click(await screen.findByRole("menuitem", { name: "Pin to top" }));
    await waitFor(() => expect(rowIds("Proposal sections").at(0)).toBe("s-20"));
    fireEvent.click(screen.getByRole("button", { name: /^Section/u }));

    expect(rowIds("Proposal sections").slice(0, 2)).toEqual(["s-20", "s-10"]);
  });
});

describe("DataTable33Example", () => {
  it("opens a section in a side sheet titled with its header", async () => {
    const user = userEvent.setup();
    show(DataTable33Example);

    await user.click(screen.getByRole("button", { name: "Open Cover page" }));

    const sheet = await screen.findByRole("dialog", { name: "Cover page" });
    expect(within(sheet).getByText("18 planned of 5 allowed (13 over)")).toBeTruthy();
  });

  it("says the pages to spare for a section under its limit", async () => {
    const user = userEvent.setup();
    show(DataTable33Example);

    await user.click(screen.getByRole("button", { name: "Open Design" }));

    const sheet = await screen.findByRole("dialog", { name: "Design" });
    expect(within(sheet).getByText("2 planned of 16 allowed (14 to spare)")).toBeTruthy();
  });
});
