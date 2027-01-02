import { type DataTableColumnDef, type DataTableFeature } from "@repo/ui/components/data-table";
import { columnLayout } from "@repo/ui/internal/data-grid/features/column-layout/column-layout";
import type { GridLayoutPreset } from "@repo/ui/internal/data-grid/features/column-layout/column-layout-state";
import { columnOrdering } from "@repo/ui/internal/data-grid/features/column-ordering/column-ordering";
import { columnSizing } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing";
import { columnVisibility } from "@repo/ui/internal/data-grid/features/column-visibility/column-visibility";
import { columnPinningFeature, columnSizingFeature, columnVisibilityFeature } from "@tanstack/react-table";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { ServedDataTable } from "../../../../../test/served-data-table";
import { hydrateFromServer } from "../../../../../test/server-render";

interface Person {
  readonly id: string;
  readonly name: string;
  readonly city: string;
  readonly age: number;
}

const people: readonly Person[] = [{ id: "1", name: "Aisha", city: "Lagos", age: 31 }];
const columns: readonly DataTableColumnDef<Person>[] = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "city", header: "City" },
  { accessorKey: "age", header: "Age" },
];
const idOf = (person: Person): string => person.id;

/** Pinning and sizing, standing in for their features. */
const pinAndSize: DataTableFeature = {
  id: "columnPinning",
  requires: [],
  tableFeatures: { columnPinningFeature, columnSizingFeature, columnVisibilityFeature },
  tableOptions: { enableColumnPinning: true },
};

const presets: readonly GridLayoutPreset[] = [
  { id: "short", label: "Short", layout: { columnVisibility: { city: false, age: false } } },
  {
    id: "by-age",
    label: "Age first",
    layout: { columnOrder: ["age", "name", "city"], columnPinning: { start: ["age"], end: [] }, columnSizing: { age: 90 } },
  },
];

const features = [pinAndSize, columnVisibility(), columnOrdering(), columnLayout({ presets })];

/** The column headers' names, in display order. */
function headers(): readonly string[] {
  return screen.getAllByRole("columnheader").map((header) => header.textContent ?? "");
}

/** The announcer's text. */
function announced(container: HTMLElement): string {
  return container.querySelector('[data-slot="data-table-announcer"]')?.textContent ?? "";
}

/** Opens the Layout menu. */
async function openLayout(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await user.click(screen.getByRole("button", { name: "Layout" }));
  return screen.findByRole("menu");
}

describe("DataTable Layout menu", () => {
  it("applies a preset as the person's change, ticks it, and resets to the first layout", async () => {
    const user = userEvent.setup();
    const onStateChange = vi.fn();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={features}
        initialState={{ columnVisibility: { city: false } }}
        onStateChange={onStateChange}
      />,
    );
    expect(headers()).toEqual(["Name", "Age"]);
    let menu = await openLayout(user);
    expect(
      within(menu)
        .getAllByRole("menuitemradio")
        .map((item) => item.getAttribute("aria-checked")),
    ).toEqual(["false", "false"]);
    expect(within(menu).getByRole("menuitem", { name: "Reset layout" })).toHaveAttribute("aria-disabled", "true");
    await user.click(within(menu).getByRole("menuitemradio", { name: "Age first" }));
    expect(headers()).toEqual(["Age", "Name"]);
    expect(announced(container)).toBe("Layout Age first applied");
    expect(onStateChange).toHaveBeenCalledWith(expect.objectContaining({ columnOrder: ["age", "name", "city"] }), {
      slice: "columnOrder",
      source: "user",
    });
    expect(screen.getByRole("columnheader", { name: /^Age/u })).toHaveStyle({ width: "90px" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    menu = await openLayout(user);
    expect(within(menu).getByRole("menuitemradio", { name: "Age first" })).toHaveAttribute("aria-checked", "true");
    await user.click(within(menu).getByRole("menuitem", { name: "Reset layout" }));
    expect(headers()).toEqual(["Name", "Age"]);
    expect(screen.getByRole("columnheader", { name: /^Age/u })).not.toHaveStyle({ width: "90px" });
    expect(announced(container)).toBe("Layout reset to how the table started");
  });

  it("is operated from the keyboard, a preset keeping the slices it does not name", async () => {
    const user = userEvent.setup();
    render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={features}
        initialState={{ columnOrder: ["city"] }}
      />,
    );
    expect(headers()).toEqual(["City", "Name", "Age"]);
    screen.getByRole("button", { name: "Layout" }).focus();
    await user.keyboard("{Enter}");
    await screen.findByRole("menu");
    await waitFor(() => expect(screen.getByRole("menuitemradio", { name: "Short" })).toHaveFocus());
    await user.keyboard("{Enter}");
    expect(headers()).toEqual(["Name"]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Layout" })).toHaveFocus());
    await user.click(screen.getByRole("button", { name: "Columns" }));
    await user.click(await screen.findByRole("menuitemcheckbox", { name: "City" }));
    expect(headers()).toEqual(["City", "Name"]);
  });

  it("offers only the reset when there are no presets", async () => {
    const user = userEvent.setup();
    render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[columnVisibility(), columnLayout()]}
      />,
    );
    const menu = await openLayout(user);
    expect(within(menu).queryAllByRole("menuitemradio")).toEqual([]);
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Reset layout"]);
  });

  it("fits and resets every column's width when column sizing is on, announcing each", async () => {
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(function scrollWidth(this: HTMLElement): number {
      return this.dataset.slot === "data-table-measure" ? (this.textContent?.length ?? 0) * 10 : 0;
    });
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[columnSizing(), columnLayout()]}
      />,
    );
    const width = (name: string): string | null =>
      screen.getByRole("separator", { name: `Resize ${name}` }).getAttribute("aria-valuenow");
    let menu = await openLayout(user);
    expect(within(menu).getByRole("menuitem", { name: "Reset all widths" })).toHaveAttribute("aria-disabled", "true");
    await user.click(within(menu).getByRole("menuitem", { name: "Fit all columns" }));
    expect(announced(container)).toBe("3 columns fitted to their content");
    expect(width("Name")).not.toBe("150");
    menu = await openLayout(user);
    await user.click(within(menu).getByRole("menuitem", { name: "Reset all widths" }));
    expect(announced(container)).toBe("Every column is back to its default width");
    expect(width("Name")).toBe("150");
    vi.restoreAllMocks();
  });

  it("fits nothing when the table cannot be found", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <ServedDataTable
        rows={people}
        columns={columns}
        getRowId={idOf}
        aria-label="People"
        features={[columnSizing(), columnLayout()]}
      />,
    );
    for (const element of container.querySelectorAll('[data-slot="data-table-resize-handle"]')) element.removeAttribute("id");
    const menu = await openLayout(user);
    await user.click(within(menu).getByRole("menuitem", { name: "Fit all columns" }));
    expect(announced(container)).toBe("");
  });

  it("passes axe with its menu open and renders on the server with the same markup", async () => {
    const user = userEvent.setup();
    const element = <ServedDataTable rows={people} columns={columns} getRowId={idOf} aria-label="People" features={features} />;
    const { container, unmount } = render(element);
    await openLayout(user);
    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(await accessibilityViolations(container)).toEqual([]);
    unmount();
    const hydrated = await hydrateFromServer(element);
    expect(hydrated.html).toContain("Layout");
    expect(hydrated.recoverable).toEqual([]);
    expect(hydrated.consoleErrors).toBe(0);
    hydrated.unmount();
  });
});
