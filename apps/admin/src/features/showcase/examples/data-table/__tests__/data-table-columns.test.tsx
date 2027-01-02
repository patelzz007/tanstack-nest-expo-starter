import { toastMessage } from "@repo/ui/components/toast";
// @vitest-environment jsdom
// The column and layout examples on the new DataTable: each draws the sample, does the one job it shows when a reader
// uses its control, passes an axe scan and logs nothing.
import { cleanup, fireEvent, screen, waitFor, within, type RenderResult } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vite-plus/test";

import { DataTable8Example } from "@/features/showcase/examples/data-table/data-table-8";
import { DataTable9Example } from "@/features/showcase/examples/data-table/data-table-9";
import { DataTable10Example } from "@/features/showcase/examples/data-table/data-table-10";
import { DataTable11Example } from "@/features/showcase/examples/data-table/data-table-11";
import { DataTable13Example } from "@/features/showcase/examples/data-table/data-table-13";
import { DataTable14Example } from "@/features/showcase/examples/data-table/data-table-14";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { renderWithRows } from "./data-table-examples-api";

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

/** Renders an example over the API, and waits for the first page of sections it reads. */
function show(Example: () => React.JSX.Element): Promise<RenderResult> {
  return renderWithRows(<Example />);
}

/** The ids of the leaf headers, in display order. */
function headerOrder(): readonly string[] {
  return [...document.querySelectorAll<HTMLElement>("thead th[data-column-id]")].map((cell) => cell.dataset.columnId ?? "");
}

/** Opens a column's header menu. */
async function openHeaderMenu(user: ReturnType<typeof userEvent.setup>, column: string): Promise<HTMLElement> {
  await user.click(screen.getByRole("button", { name: `Options for ${column}` }));
  return screen.findByRole("menu");
}

const EXAMPLES: readonly (readonly [string, () => React.JSX.Element])[] = [
  ["8 visibility and pinning", DataTable8Example],
  ["9 resizing", DataTable9Example],
  ["10 reordering", DataTable10Example],
  ["11 every header control", DataTable11Example],
  ["13 layout", DataTable13Example],
  ["14 mobile cards", DataTable14Example],
];

describe.each(EXAMPLES)("example %s", (_name, Example) => {
  it("draws the sample's sections and has no serious accessibility problem", async () => {
    const { container } = await show(Example);

    expect(screen.getAllByText("Cover page").length).toBeGreaterThan(0);
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});

describe("DataTable8Example", () => {
  it("hides a column from the Columns menu, but never the Section column", async () => {
    const user = userEvent.setup();
    await show(DataTable8Example);

    await user.click(screen.getByRole("button", { name: "Columns" }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByRole("menuitemcheckbox", { name: "Section" }).getAttribute("aria-disabled")).toBe("true");
    await user.click(within(menu).getByRole("menuitemcheckbox", { name: "Type" }));

    await waitFor(() => expect(headerOrder()).not.toContain("type"));
  });

  it("pins a column to the start from its header menu", async () => {
    const user = userEvent.setup();
    await show(DataTable8Example);

    const menu = await openHeaderMenu(user, "Reviewer");
    await user.click(within(menu).getByRole("menuitem", { name: "Pin to start" }));

    await waitFor(() => expect(headerOrder().at(0)).toBe("reviewer"));
  });
});

describe("DataTable9Example", () => {
  beforeEach((): void => window.localStorage.clear());

  it("widens a column with the arrow keys on its resize handle, and keeps the width for the next visit", async () => {
    const first = await show(DataTable9Example);

    const handle = screen.getByRole("separator", { name: "Resize Type" });
    const before = Number(handle.getAttribute("aria-valuenow"));
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    expect(Number(handle.getAttribute("aria-valuenow"))).toBe(before + 10);
    first.unmount();

    await show(DataTable9Example);
    await waitFor(() =>
      expect(Number(screen.getByRole("separator", { name: "Resize Type" }).getAttribute("aria-valuenow"))).toBe(before + 10),
    );
  });

  it("sets an exact width from the column menu and resets every width from the Layout menu", async () => {
    const user = userEvent.setup();
    await show(DataTable9Example);
    const width = (): string | null => screen.getByRole("separator", { name: "Resize Status" }).getAttribute("aria-valuenow");

    const menu = await openHeaderMenu(user, "Status");
    expect(within(menu).getByText("Width: 140 px")).toBeTruthy();
    await user.click(within(menu).getByRole("menuitem", { name: "Set width…" }));
    const field = within(await screen.findByRole("dialog", { name: "Width of Status" })).getByRole("textbox", {
      name: "Width in pixels",
    });
    await user.clear(field);
    await user.type(field, "220{Enter}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(width()).toBe("220");

    await user.click(screen.getByRole("button", { name: "Layout" }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Reset all widths" }));
    expect(width()).toBe("140");
  });
});

describe("DataTable10Example", () => {
  it("moves a column towards the end from its header menu", async () => {
    const user = userEvent.setup();
    await show(DataTable10Example);

    const menu = await openHeaderMenu(user, "Section");
    await user.click(within(menu).getByRole("menuitem", { name: "Move right" }));

    await waitFor(() => expect(headerOrder().slice(0, 2)).toEqual(["type", "header"]));
  });
});

describe("DataTable11Example", () => {
  it("sorts the columns that allow it, and not Status", async () => {
    await show(DataTable11Example);

    expect(screen.queryByRole("button", { name: /^Status/u })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Target/u }));

    const header = document.querySelector<HTMLElement>('th[data-column-id="target"]');
    // A number column sorts largest first on its first click, as TanStack does.
    expect(header?.getAttribute("aria-sort")).toBe("descending");
  });

  it("resizes every column but Reviewer", async () => {
    await show(DataTable11Example);

    expect(screen.getByRole("separator", { name: "Resize Type" })).toBeTruthy();
    expect(screen.queryByRole("separator", { name: "Resize Reviewer" })).toBeNull();
  });
});

describe("DataTable13Example", () => {
  it("starts compact and switches density from the menu", async () => {
    const user = userEvent.setup();
    const { container } = await show(DataTable13Example);

    const root = (): Element | null => container.querySelector("[data-density]");
    expect(root()?.getAttribute("data-density")).toBe("compact");
    await user.click(screen.getByRole("button", { name: "Density" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Spacious" }));

    await waitFor(() => expect(root()?.getAttribute("data-density")).toBe("spacious"));
  });

  it("bounds the scroll box, so the header sticks", async () => {
    const { container } = await show(DataTable13Example);

    const viewport = container.querySelector<HTMLElement>('[data-slot="data-table-viewport"]');
    expect(viewport?.style.maxHeight).toBe("320px");
    expect(container.querySelector("table")?.className).toContain("w-auto");
  });
});

describe("DataTable14Example", () => {
  it("draws the rows as cards too, and views a section from its actions", async () => {
    const info = vi.spyOn(toastMessage, "info").mockImplementation((): string => "");
    const user = userEvent.setup();
    const { container } = await show(DataTable14Example);

    expect(container.querySelectorAll('[data-slot="data-table-card"]').length).toBe(5);
    const menuButton = screen.getAllByRole("button", { name: "Actions for s-1" }).at(0);
    if (menuButton === undefined) throw new Error("the first row has an actions menu");
    await user.click(menuButton);
    await user.click(await screen.findByRole("menuitem", { name: "View" }));

    expect(info).toHaveBeenCalledWith({ title: 'Viewing "Cover page"' });
    info.mockRestore();
  });
});
